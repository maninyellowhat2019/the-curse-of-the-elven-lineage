"use server";

import {and,eq,sql,type SQL} from "drizzle-orm";
import {getDb} from "@/db";
import {characters as c,type Character} from "@/db/schema";
import {ownCharacter} from "@/lib/play-read";
import {requireSession} from "@/lib/auth";
import {isWorldId} from "@/lib/world-meta";
import {parseCharacterInput} from "@/lib/character-input";
import {ABILITY_KEYS,COINS,SKILLS,type AbilityKey} from "@/lib/dnd";
import {storeImage} from "@/lib/media-storage.mjs";
import {mediaUrl} from "@/lib/media-url";
import type {Change} from "@/lib/sheet";

class Invalid extends Error {}
type Result={change:Change;error?:never}|{error:string;conflict?:boolean;change?:never};
const stale={error:"Лист изменился на другом устройстве. Ваш ввод сохранён в этом окне. Сверьте изменения перед повтором.",conflict:true};
export async function saveSection(data:FormData):Promise<Result>{
  const {campaign,user}=await requireSession();
  const id=data.get("id"),version=data.get("revision");
  if(!campaign||!isWorldId(id)||typeof version!=="string"||!/^\d{1,10}$/.test(version))return {error:"Лист недоступен."};
  const revision=Number(version);
  const scope=and(ownCharacter(campaign.id,user.id,id),eq(c.draftStep,0),eq(c.revision,revision));
  const kind=data.get("section");
  const text=(key:string,max=20000,required=false)=>{
    const value=data.get(key);
    if(typeof value!=="string"||value.length>max||(required&&!value.trim()))throw new Invalid("Проверьте заполнение и длину полей.");
    return value.trim();
  };
  const integer=(key:string,min:number,max:number)=>{
    const raw=text(key,16,true).replace("−","-");
    const n=Number(raw);
    if(!/^[+-]?\d+$/.test(raw)||n<min||n>max)throw new Invalid("Нужно целое число от "+min+" до "+max+".");
    return n;
  };
  const check=(key:string)=>data.get(key)==="on";
  const fields:Partial<Character>={};
  let entry:Change["entry"],guard:SQL|undefined;
  const expressions:Partial<Record<"spells"|"attacks"|"hitDiceSpent"|"abilities"|"saveProfs"|"skillProfs",SQL>>={};
  const db=getDb();
  const now=new Date();
  try{
    switch(kind){
      case "ac": fields.ac=integer("ac",0,99);break;
      case "speed": fields.speed=integer("speed",0,999);break;
      case "combat":
        fields.hitDice=text("hitDice",20);fields.darkvision=integer("darkvision",0,999);
        fields.exhaustion=integer("exhaustion",0,6);break;
      case "health":{
        fields.hpMax=integer("hpMax",0,9999);fields.hpCurrent=integer("hpCurrent",0,fields.hpMax);
        if(fields.hpCurrent>0||!fields.hpMax)fields.deathSuccesses=fields.deathFailures=0;
        if(!fields.hpMax)fields.hpTemp=0;
        if(!fields.hpCurrent)fields.concentration="";
        break;
      }
      case "mana":
        fields.manaMax=integer("manaMax",0,9999);fields.mana=integer("mana",0,fields.manaMax);break;
      case "profile":{
        fields.name=text("name",80,true);fields.level=integer("level",1,20);
        fields.race=text("race",60);fields.charClass=text("charClass",60);
        fields.publicName=text("publicName",80);fields.publicBio=text("publicBio");fields.bio=text("bio");
        fields.usesMagic=check("usesMagic");fields.isHidden=!check("visible");
        fields.shareSheet=!fields.isHidden&&check("shareSheet");
        fields.age=text("age",40);fields.subclass=text("subclass",60);fields.background=text("background",80);
        fields.alignment=text("alignment",60);fields.experience=integer("experience",0,999999);
        fields.appearance=text("appearance");fields.backstory=text("backstory");
        expressions.hitDiceSpent=sql`least(${c.hitDiceSpent},${fields.level})`;
        if(data.has("portrait")){
          const image=text("portrait",900000);
          if(image&&!image.startsWith("data:image/"))throw new Invalid("Неверный формат портрета.");
          if(image){
            const [allowed]=await db.select({id:c.id}).from(c).where(scope);
            if(!allowed)return stale;
            try{fields.portraitUrl=await storeImage(image,campaign.id)}catch{return {error:"Не удалось сохранить портрет. Проверьте изображение и повторите попытку."}}
          }else fields.portraitUrl="";
        }
        break;
      }
      case "ability":{
        const key=text("key",3) as AbilityKey;
        if(!ABILITY_KEYS.includes(key))throw new Invalid("Неизвестная характеристика.");
        const score=integer("score",1,30);
        const ranks=Object.fromEntries(SKILLS.filter(s=>s.ability===key).map(s=>[s.key,integer(s.key,0,2)]));
        expressions.abilities=sql`${c.abilities} || ${JSON.stringify({[key]:score})}::jsonb`;
        expressions.skillProfs=sql`${c.skillProfs} || ${JSON.stringify(ranks)}::jsonb`;
        expressions.saveProfs=sql`(${c.saveProfs} - ${key}::text) || ${JSON.stringify(check("save")?[key]:[])}::jsonb`;
        break;
      }
      case "features":fields.features=text("features");fields.traits=text("traits");break;
      case "notes":fields.notes=text("notes");break;
      case "equipment":
        fields.equipment=text("equipment");
        fields.coins=Object.fromEntries(COINS.map(v=>[v.key,integer(v.key,0,9999999)])) as Character["coins"];
        break;
      case "magic":{
        const key=text("spellAbility",4);
        if(key!=="none"&&!ABILITY_KEYS.includes(key as AbilityKey))throw new Invalid("Выберите характеристику.");
        fields.spellAbility=key as Character["spellAbility"];break;
      }
      case "dc":fields.spellDcOverride=text("override",16)===""?null:integer("override",0,9999);break;
      case "bonus":fields.spellAttackOverride=text("override",16)===""?null:integer("override",-9999,9999);break;
      case "attacks":case "spells":{
        const limit=kind==="spells"?200:50;
        const index=integer("index",0,limit-1);
        const remove=check("remove"),append=check("append")&&!remove;
        const column=c[kind];
        guard=append?sql`jsonb_array_length(${column})=${index}`:sql`jsonb_array_length(${column})>${index}`;
        // Only one entry crosses the network. The revision condition protects
        // array positions even when a concurrent deletion shifts the indices.
        const row=remove?{}:{...Object.fromEntries(data),name:text("name",80,true),
          ...(kind==="spells"?{level:integer("level",0,9),manaCost:text("manaCost",16)===""?null:integer("manaCost",0,9999)}:{})};
        const parsed=parseCharacterInput({name:"entry",[kind]:[row]});
        if(!parsed.ok)return {error:parsed.error};
        entry=kind==="spells"?{list:kind,index,value:remove?null:parsed.value.spells[0]}:
          {list:kind,index,value:remove?null:parsed.value.attacks[0]};
        expressions[kind]=remove?sql`${column} - ${index}::int`:
          sql`jsonb_set(${column},ARRAY[${String(index)}::text],${JSON.stringify(entry.value)}::jsonb,true)`;
        break;
      }
      default:return {error:"Неизвестный раздел."};
    }
    if(["mana","magic","spells","dc","bonus"].includes(String(kind)))guard=and(guard,eq(c.usesMagic,true));
    const [saved]=await db.update(c).set({...fields,...expressions,revision:revision+1,updatedAt:now})
      .where(and(scope,guard)).returning({revision:c.revision,hitDiceSpent:c.hitDiceSpent,
        ...(kind==="ability"?{abilities:c.abilities,saveProfs:c.saveProfs,skillProfs:c.skillProfs}:{})});
    if(!saved)return stale;
    if(fields.portraitUrl)fields.portraitUrl=mediaUrl("characters",id,0,"full",now);
    return {change:{fields:{...fields,...saved},entry}};
  }catch(error){
    if(error instanceof Invalid)return {error:error.message};
    return {error:"Сервер не подтвердил сохранение. Проверьте подключение и повторите."};
  }
}
