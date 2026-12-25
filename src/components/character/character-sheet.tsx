"use client";
import {MAX_ATTACKS, MAX_SPELLS} from "@/lib/character-input";
import {useMemo,useEffect,useRef,useState,type ReactNode} from "react";
import {Pencil} from "lucide-react";
import {ABILITIES,SKILLS,COINS,abilityModifier,passivePerception,proficiencyBonus,formatModifier,spellSaveDc,spellAttackBonus,type AbilityKey} from "@/lib/dnd";
import type {Shared,Editor} from "@/lib/sheet";
import {restoration} from "@/lib/resources";

type Edit=(target:Editor)=>void;
const columns:AbilityKey[][]=[["str","dex","int"],["con","wis","cha"]];
const ranks=["Без владения","Владение","Экспертиза"];
function Rank({rank}:{rank:number}){
  return <i className={"rank25 r"+rank} role="img" aria-label={ranks[rank]} title={ranks[rank]}/>;
}
function Row({name,rank,bonus,save}:{name:string;rank:number;bonus:number;save?:boolean}){
  return <span className={"skill25"+(save?" saveRow25":"")}><Rank rank={rank}/><span>{name}</span><b>{formatModifier(bonus)}</b></span>
}
function Block({title,action,children}:{title:string;action?:ReactNode;children:ReactNode}){
  return <section className="paper24 pad24"><div className="heading24"><h2>{title}</h2>{action}</div>{children}</section>
}
export function CharacterSheet({character,edit,onCheck,children}:{
  character:Shared;edit?:Edit;onCheck?:()=>void;children?:ReactNode
}){
  const prof=proficiencyBonus(character.level);
  const control=(target:Editor,label="Изменить")=>edit&&<button className="touch24" onClick={()=>edit(target)}>{label}</button>;
  return <div className="space-y-3">
    <Block title="Характеристики и навыки" action={onCheck&&<button className="btn24" onClick={onCheck}>Проверка</button>}>
      <div className="legend25">{ranks.map((v,i)=><span key={v}><Rank rank={i}/>{v}</span>)}</div>
      <div className="columns25">{columns.map(keys=><div key={keys[0]}>{keys.map(key=>{
        const score=character.abilities[key],base=abilityModifier(score),save=Number(character.saveProfs.includes(key));
        const name=ABILITIES.find(a=>a.key===key)!.label;
        const body=<><span className="cap25">{name}{edit&&<Pencil size={14}/>}</span>
          <span className="values25">{score}<b>{formatModifier(base)}</b></span>
          <Row save name="Спасбросок" rank={save} bonus={base+prof*save}/>
          {SKILLS.filter(s=>s.ability===key).map(s=>{
            const rank=character.skillProfs[s.key]??0;
            return <Row key={s.key} rank={rank} name={s.label} bonus={base+rank*prof}/>
          })}</>;
        return edit?<button className="ability25" key={key} aria-label={"Изменить · "+name} onClick={()=>edit({kind:"ability",key})}>{body}</button>:
          <div className="ability25" key={key}>{body}</div>
      })}</div>)}</div>
    </Block>
    {children}
    {(edit||character.attacks.length>0)&&<Block title="Атаки" action={character.attacks.length<MAX_ATTACKS&&control({kind:"attacks",index:character.attacks.length},"＋ Добавить атаку")}>
      {character.attacks.map((attack,index)=><div className="row24" key={index}><div><strong>{attack.name||"Без названия"}</strong> · {attack.bonus} · {attack.damage}<p>{attack.notes}</p></div>
        {control({kind:"attacks",index})}</div>)}
    </Block>}
    {(edit||character.features||character.traits)&&<Block title="Умения и черты" action={control({kind:"features"})}>
      {[character.features,character.traits].map((s,i)=>s&&<p key={i} className="whitespace-pre-wrap py-1">{s}</p>)}
    </Block>}
    <Block title="Снаряжение и деньги" action={control({kind:"equipment"})}>
      <p className="whitespace-pre-wrap">{character.equipment||"Инвентарь пуст."}</p>
      <div className="flex flex-wrap gap-3 mt-2">{COINS.map(v=><span key={v.key} title={v.title}>{character.coins[v.key]??0} {v.label}</span>)}</div>
    </Block>
  </div>
}

export function SpellBook({c: character,edit,concentrate,lastEdit}:{c:Shared;edit?:Edit;concentrate?:(name:string)=>void;lastEdit?:{index:number}}){
  const [query,setQuery]=useState(""),[level,setLevel]=useState("");
  const ref=useRef<HTMLDivElement>(null);
  const prof=proficiencyBonus(character.level);
  const dc=character.spellDcOverride??spellSaveDc(character.spellAbility,character.abilities,prof);
  const attack=character.spellAttackOverride??spellAttackBonus(character.spellAbility,character.abilities,prof);
  const field=(target:Editor,label:string)=>edit?<button onClick={()=>edit(target)}>{label} <Pencil size={14}/></button>:<span>{label}</span>;
  const filterText = query.trim().toLowerCase();
  const match=(spell:Shared["spells"][number])=>(!level||String(spell.level)===level)&&spell.name.toLowerCase().includes(filterText);
  const ordered = useMemo(() => character.spells.map((spell,index)=>({spell,index})).sort((a,b)=>a.spell.level-b.spell.level), [character.spells]);
  const rows = ordered.filter(({spell})=>match(spell));
  useEffect(()=>{
    if(!lastEdit)return;
    const spell=character.spells[lastEdit.index];
    if(!spell)return;
    if(!match(spell)){setQuery("");setLevel("")}
    const frame=requestAnimationFrame(()=>{
      const row=ref.current?.querySelector<HTMLDetailsElement>('[data-spell="'+lastEdit.index+'"]');
      if(row){row.open=true;row.querySelector("summary")?.scrollIntoView({block:"nearest"})}
    });
    return ()=>cancelAnimationFrame(frame);
  },[lastEdit]);
  return <div ref={ref}><Block title={"Заклинания · "+character.spells.length} action={edit&&character.spells.length<MAX_SPELLS&&
    <button className="touch24" onClick={()=>edit({kind:"spells",index:character.spells.length})}>＋ Добавить</button>}>
    <div className="casting25">{field({kind:"dc"},"Спасбросок "+(dc??"—"))}{field({kind:"bonus"},"Атака "+(attack===null?"—":formatModifier(attack)))}
      {field({kind:"magic"},ABILITIES.find(a=>a.key===character.spellAbility)?.label??"Базовая характеристика")}</div>
    <div className="filter25"><input type="search" className="field24" aria-label="Поиск заклинания" placeholder="Поиск заклинания" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Уровень заклинания" className="field24" value={level} onChange={e=>setLevel(e.target.value)}>
        <option value="">Все уровни</option>{Array.from({length:10},(_,index)=><option key={index} value={index}>{index?index+" ур.":"Заговоры"}</option>)}
      </select></div>
    {!rows.length&&<p>{character.spells.length?"Ничего не найдено.":"Заклинаний пока нет."}</p>}
    {rows.map(({spell,index})=><details key={index} className="spell25" data-spell={index}>
      <summary><span>{spell.name||"Без названия"}</span><small>{spell.level?spell.level+" ур.":"Заговор"}</small>
        <b>{spell.manaCost==null?"—":spell.manaCost===0?"Бесплатно":spell.manaCost+" маны"}</b></summary>
      <div><p className="text-sm">{[spell.school,spell.castingTime,spell.range,spell.duration,spell.components].filter(Boolean).join(" · ")}</p>
        <p className="whitespace-pre-wrap my-2">{spell.description}</p>
        {edit&&<div className="flex flex-wrap gap-2"><button className="btn24" onClick={()=>edit({kind:"spells",index})}>Изменить</button>
          {spell.name&&concentrate&&<button className="btn24" onClick={()=>concentrate(character.concentration===spell.name?"":spell.name)}>{character.concentration===spell.name?"Снять концентрацию":"Начать концентрацию"}</button>}</div>}
      </div>
    </details>)}
  </Block></div>
}

export function GroupSheet({c: character}:{c:Shared}){
  const prof=proficiencyBonus(character.level);
  return <div className="space-y-3">
    <Block title="Игровой лист · только чтение">
      <div className="read25">{[
        ["Хиты",character.hpCurrent+" / "+character.hpMax],["Врем. хиты",character.hpTemp],...(character.usesMagic?[["Мана",character.mana+" / "+character.manaMax]]:[]),
        ["Класс доспехов",character.ac],["Скорость",character.speed+" фт."],["Мастерство","+"+prof],["Вдохновение",character.inspiration?"Есть":"Нет"],
        ["Инициатива",formatModifier(abilityModifier(character.abilities.dex))],["Восприятие",passivePerception(character.abilities,character.skillProfs,prof)],
        ["Кости хитов",(character.hitDice||"—")+" · "+(character.level-character.hitDiceSpent)+"/"+character.level],["Тёмное зрение",character.darkvision+" фт."],["Истощение",character.exhaustion]
      ].map(([label,value])=><div key={label}>{label}<b>{value}</b></div>)}</div>
      <p>{character.conditions.join(" · ")}</p>
      {character.usesMagic&&character.concentration&&<p>Концентрация · {character.concentration}</p>}
      {character.hpMax>0&&!character.hpCurrent&&<p>Успехи {character.deathSuccesses}/3 · Провалы {character.deathFailures}/3</p>}
    </Block>
    <CharacterSheet character={character}>{character.counters.length>0&&<Block title="Счётчики">{character.counters.map(v=>
      <div key={v.id} className="row24"><span>{v.name} · {restoration[v.reset]}</span><b>{v.current}{v.max!==null?" / "+v.max:""}</b></div>)}</Block>}
    </CharacterSheet>
    {character.usesMagic&&<SpellBook c={character}/>}
  </div>
}
