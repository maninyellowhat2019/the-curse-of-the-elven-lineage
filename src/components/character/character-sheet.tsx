"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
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
export function CharacterSheet({character:c,edit,onCheck,children}:{
  character:Shared;edit?:Edit;onCheck?:()=>void;children?:ReactNode
}){
  const prof=proficiencyBonus(c.level);
  const control=(target:Editor,label="Изменить")=>edit&&<button className="touch24" onClick={()=>edit(target)}>{label}</button>;
  return <div className="space-y-3">
    <Block title="Характеристики и навыки" action={onCheck&&<button className="btn24" onClick={onCheck}>Проверка</button>}>
      <div className="legend25">{ranks.map((v,i)=><span key={v}><Rank rank={i}/>{v}</span>)}</div>
      <div className="columns25">{columns.map(keys=><div key={keys[0]}>{keys.map(key=>{
        const score=c.abilities[key],base=abilityModifier(score),save=Number(c.saveProfs.includes(key));
        const name=ABILITIES.find(a=>a.key===key)!.label;
        const body=<><span className="cap25">{name}{edit&&<Pencil size={14}/>}</span>
          <span className="values25">{score}<b>{formatModifier(base)}</b></span>
          <Row save name="Спасбросок" rank={save} bonus={base+prof*save}/>
          {SKILLS.filter(s=>s.ability===key).map(s=>{
            const rank=c.skillProfs[s.key]??0;
            return <Row key={s.key} rank={rank} name={s.label} bonus={base+rank*prof}/>
          })}</>;
        return edit?<button className="ability25" key={key} aria-label={"Изменить · "+name} onClick={()=>edit({kind:"ability",key})}>{body}</button>:
          <div className="ability25" key={key}>{body}</div>
      })}</div>)}</div>
    </Block>
    {children}
    {(edit||c.attacks.length>0)&&<Block title="Атаки" action={c.attacks.length<50&&control({kind:"attacks",index:c.attacks.length},"＋ Добавить атаку")}>
      {c.attacks.map((a,i)=><div className="row24" key={i}><div><strong>{a.name||"Без названия"}</strong> · {a.bonus} · {a.damage}<p>{a.notes}</p></div>
        {control({kind:"attacks",index:i})}</div>)}
    </Block>}
    {(edit||c.features||c.traits)&&<Block title="Умения и черты" action={control({kind:"features"})}>
      {[c.features,c.traits].map((s,i)=>s&&<p key={i} className="whitespace-pre-wrap py-1">{s}</p>)}
    </Block>}
    <Block title="Снаряжение и деньги" action={control({kind:"equipment"})}>
      <p className="whitespace-pre-wrap">{c.equipment||"Инвентарь пуст."}</p>
      <div className="flex flex-wrap gap-3 mt-2">{COINS.map(v=><span key={v.key} title={v.title}>{c.coins[v.key]??0} {v.label}</span>)}</div>
    </Block>
  </div>
}

export function SpellBook({c,edit,concentrate,lastEdit}:{c:Shared;edit?:Edit;concentrate?:(name:string)=>void;lastEdit?:{index:number}}){
  const [query,search]=useState(""),[level,filter]=useState("");
  const ref=useRef<HTMLDivElement>(null);
  const prof=proficiencyBonus(c.level);
  const dc=c.spellDcOverride??spellSaveDc(c.spellAbility,c.abilities,prof);
  const attack=c.spellAttackOverride??spellAttackBonus(c.spellAbility,c.abilities,prof);
  const field=(target:Editor,label:string)=>edit?<button onClick={()=>edit(target)}>{label} <Pencil size={14}/></button>:<span>{label}</span>;
  const match=(s:Shared["spells"][number])=>(!level||String(s.level)===level)&&s.name.toLowerCase().includes(query.trim().toLowerCase());
  const rows=c.spells.map((s,i)=>({s,i})).filter(({s})=>match(s)).sort((a,b)=>a.s.level-b.s.level);
  useEffect(()=>{
    if(!lastEdit)return;
    const s=c.spells[lastEdit.index];
    if(!s)return;
    if(!match(s)){search("");filter("")}
    const frame=requestAnimationFrame(()=>{
      const row=ref.current?.querySelector<HTMLDetailsElement>('[data-spell="'+lastEdit.index+'"]');
      if(row){row.open=true;row.querySelector("summary")?.scrollIntoView({block:"nearest"})}
    });
    return ()=>cancelAnimationFrame(frame);
  },[lastEdit]);
  return <div ref={ref}><Block title={"Заклинания · "+c.spells.length} action={edit&&c.spells.length<200&&
    <button className="touch24" onClick={()=>edit({kind:"spells",index:c.spells.length})}>＋ Добавить</button>}>
    <div className="casting25">{field({kind:"dc"},"Спасбросок "+(dc??"—"))}{field({kind:"bonus"},"Атака "+(attack===null?"—":formatModifier(attack)))}
      {field({kind:"magic"},ABILITIES.find(a=>a.key===c.spellAbility)?.label??"Базовая характеристика")}</div>
    <div className="filter25"><input type="search" className="field24" aria-label="Поиск заклинания" placeholder="Поиск заклинания" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Уровень заклинания" className="field24" value={level} onChange={e=>filter(e.target.value)}>
        <option value="">Все уровни</option>{Array.from({length:10},(_,i)=><option key={i} value={i}>{i?i+" ур.":"Заговоры"}</option>)}
      </select></div>
    {!rows.length&&<p>{c.spells.length?"Ничего не найдено.":"Заклинаний пока нет."}</p>}
    {rows.map(({s,i})=><details key={i} className="spell25" data-spell={i}>
      <summary><span>{s.name||"Без названия"}</span><small>{s.level?s.level+" ур.":"Заговор"}</small>
        <b>{s.manaCost==null?"—":s.manaCost===0?"Бесплатно":s.manaCost+" маны"}</b></summary>
      <div><p className="text-sm">{[s.school,s.castingTime,s.range,s.duration,s.components].filter(Boolean).join(" · ")}</p>
        <p className="whitespace-pre-wrap my-2">{s.description}</p>
        {edit&&<div className="flex flex-wrap gap-2"><button className="btn24" onClick={()=>edit({kind:"spells",index:i})}>Изменить</button>
          {s.name&&concentrate&&<button className="btn24" onClick={()=>concentrate(c.concentration===s.name?"":s.name)}>{c.concentration===s.name?"Снять концентрацию":"Начать концентрацию"}</button>}</div>}
      </div>
    </details>)}
  </Block></div>
}

export function GroupSheet({c}:{c:Shared}){
  const prof=proficiencyBonus(c.level);
  return <div className="space-y-3">
    <Block title="Игровой лист · только чтение">
      <div className="read25">{[
        ["Хиты",c.hpCurrent+" / "+c.hpMax],["Врем. хиты",c.hpTemp],...(c.usesMagic?[["Мана",c.mana+" / "+c.manaMax]]:[]),
        ["Класс доспехов",c.ac],["Скорость",c.speed+" фт."],["Мастерство","+"+prof],["Вдохновение",c.inspiration?"Есть":"Нет"],
        ["Инициатива",formatModifier(abilityModifier(c.abilities.dex))],["Восприятие",passivePerception(c.abilities,c.skillProfs,prof)],
        ["Кости хитов",(c.hitDice||"—")+" · "+(c.level-c.hitDiceSpent)+"/"+c.level],["Тёмное зрение",c.darkvision+" фт."],["Истощение",c.exhaustion]
      ].map(([label,value])=><div key={label}>{label}<b>{value}</b></div>)}</div>
      <p>{c.conditions.join(" · ")}</p>
      {c.usesMagic&&c.concentration&&<p>Концентрация · {c.concentration}</p>}
      {c.hpMax>0&&!c.hpCurrent&&<p>Успехи {c.deathSuccesses}/3 · Провалы {c.deathFailures}/3</p>}
    </Block>
    <CharacterSheet character={c}>{c.counters.length>0&&<Block title="Счётчики">{c.counters.map(v=>
      <div key={v.id} className="row24"><span>{v.name} · {restoration[v.reset]}</span><b>{v.current}{v.max!==null?" / "+v.max:""}</b></div>)}</Block>}
    </CharacterSheet>
    {c.usesMagic&&<SpellBook c={c}/>}
  </div>
}
