"use client";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

import {useEffect,useRef,useState, type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {Heart,Droplet,Shield,Footprints,Award,Star,Pencil,BookOpen,Plus,Minus,X} from "lucide-react";
import Link,{ProgressLine} from "@/components/navigation-progress";
import {playCharacterAction} from "@/lib/actions/characters";
import {playPatch,type PlayState} from "@/lib/character-play";
import {proficiencyBonus,abilityModifier,formatModifier,passivePerception} from "@/lib/dnd";
import {restoration,rested,type Counter} from "@/lib/resources";
import dynamic from "next/dynamic";
import type {Character} from "@/db/schema";

const CharacterSheet=dynamic(()=>import("./character-sheet").then(m=>m.CharacterSheet),{
  loading:()=><p role="status">Открываем лист…</p>,
});
import {applyChange,type Change,type Editor} from "@/lib/sheet";
const SheetEditor=dynamic(()=>import("./sheet-editor").then(m=>m.SheetEditor),{loading:()=><ProgressLine/>});
const SpellBook=dynamic(()=>import("./character-sheet").then(m=>m.SpellBook),{loading:()=><p role="status">Открываем заклинания…</p>});
const Roll=dynamic(()=>import("./roll").then(m=>m.Roll),{
  loading:()=><p role="status">Подготавливаем проверку…</p>,
});

type Hero=PlayState & Pick<Character,"name"|"charClass"|"race"|"portraitUrl"|"abilities"|"skillProfs"|"hitDice"|"darkvision">;
const tabs = ["Лист", "Магия"] as const;
type Tab = (typeof tabs)[number];
type Operation=Record<string,string>;
type Modal="hp"|"mana"|"temp"|"conditions"|"counter"|"rest"|"check";
function Dialog({close,title,children}:{close:()=>void;title:string;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[]);
  return <dialog ref={ref} className="paper24 dialog24" aria-label={title} onCancel={e=>{e.preventDefault();close()}}>
    <div className="flex items-center justify-between gap-2"><h2>{title}</h2><button className="btn24" aria-label="Закрыть" onClick={close}><X size={17}/></button></div>
    {children}
  </dialog>;
}
function Gauge({name,value,max,minus,plus,edit,mana=false,counter=false}:{
  name:string;value:number;max:number|null;minus:()=>void;plus:()=>void;edit:()=>void;mana?:boolean;counter?:boolean;
}){
  return <div className={"gauge24"+(mana?" mana25":"")}>
    <button className="glabel24" onClick={edit} aria-label={name+" · изменить значение"}>
      {max!==null&&!counter&&(mana?<Droplet color="#266780" size={18}/>:<Heart color="#953d29" size={18}/>)}
      <span>{name}</span><b aria-live="polite">{value}{max!==null&&<small> / {max}</small>}</b>
      {!!max&&!counter&&<i><span style={{width:Math.min(100,value*100/max)+"%",background:mana?"#357c92":"#b44b32"}}/></i>}
    </button>
    <button className="btn24" aria-label={name+" −1"} disabled={value===0&&(counter||mana)} onClick={minus}><Minus size={16}/></button>
    <button className="btn24" aria-label={name+" +1"} disabled={value>=(max??9999)} onClick={plus}><Plus size={16}/></button>
  </div>
}

export function PlayPanel({initial,sheet:source,resources=false,profile=false}:{initial:Hero;sheet?:Character;resources?:boolean;profile?:boolean}){
  const router=useRouter();
  const [c,set]=useState(initial);
  const sheet=source?{...source,...c}:undefined;
  const [editor,setEditor]=useState<Editor|null>(profile?{kind:"profile"}:null);
  const [lastEdit,markEdit]=useState<{index:number}>();
  const [notice,announce]=useState("");
  useEffect(()=>{
    if(!notice)return;
    const t=setTimeout(()=>announce(""),1500);
    return ()=>clearTimeout(t);
  },[notice]);
  useEffect(()=>{
    if(!resources)return;
    const jump=()=>{
      const el=document.getElementById("counters25");
      if(el)el.scrollIntoView();
      return !!el;
    };
    if(jump())return;
    const observer=new MutationObserver(()=>{if(jump())observer.disconnect()});
    observer.observe(document.body,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[resources]);
  const locked=useRef(false);
  const [compact,shrink]=useState(false);
  useEffect(()=>{
    if(!sheet)return;
    const update=()=>shrink(window.scrollY>285);
    update();
    window.addEventListener("scroll",update,{passive:true});
    return ()=>window.removeEventListener("scroll",update);
  },[source]);
  const [pending,busy]=useState(false),[error,fail]=useState(""),[modal,show]=useState<Modal|null>(null);
  const [editing,select]=useState<Counter>(),[amount,change]=useState("1");
  const [tab,go]=useState<Tab>("Лист");
  function edit(target:Editor){
    if(locked.current)return;
    fail("");show(null);setEditor(target)
  }
  function saved(change:Change){
    set(prev=>applyChange(prev,change));
    if(change.entry?.list==="spells")markEdit(change.entry.value?{index:change.entry.index}:undefined);
    setEditor(null);announce("Сохранено")
  }
  useEffect(()=>{
    if(!modal&&!editor&&!locked.current)set(prev=>initial.revision>=prev.revision?initial:prev);

  },[initial,tab,modal,editor]);
  useEffect(()=>{if(!c.usesMagic)go("Лист")},[c.usesMagic]);
  useEffect(()=>{
    // A history restore can fire all three events. Skip refresh if we have
    // left the game, and let an in-flight mutation finish without interruption.
    let timer:number|undefined;
    const refresh=()=>{
      window.clearTimeout(timer);
      if(!document.hidden&&!locked.current)timer=window.setTimeout(()=>{
        if(!document.hidden&&!locked.current)router.refresh();
      },100);
    };
    document.addEventListener("visibilitychange",refresh);
    const restore=(event:PageTransitionEvent)=>{if(event.persisted)refresh()};
    window.addEventListener("pageshow",restore);
    window.addEventListener("popstate",refresh);
    return ()=>{
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("pageshow",restore);
      window.removeEventListener("popstate",refresh);
    };
  },[router]);

  const game="/game/"+c.id;
  const prof=proficiencyBonus(c.level);
  const hp=modal==="hp";
  const n=Number(amount);
  const available=hp?c.hpCurrent+c.hpTemp:c.mana;
  const limit=hp?c.hpMax:c.manaMax;
  const current=hp?c.hpCurrent:c.mana;
  function open(type:Modal|null,item?:Counter){
    if(locked.current)return;
    fail("");show(type);select(item);change(type==="temp"?String(c.hpTemp):"1");
  }

  async function send(op:string,fields:Operation={}){
    if(locked.current)return;
    if((modal==="counter"||modal==="conditions")&&initial.revision>c.revision){
      fail("Лист изменился. Откройте настройки заново.");return;
    }
    const input={...fields,op};
    const before=c;
    if(op!=="counter-save"){
      const preview=playPatch(c,input);
      if(!preview.ok){fail(preview.error);return}
      set({...c,...preview.patch});
    }
    const form=new FormData();
    for(const [key,value] of Object.entries({...input,id:c.id,revision:String(c.revision)}))form.set(key,value);
    locked.current=true;busy(true);fail("");
    try{
      const answer=await playCharacterAction(form);
      set(answer.state&&!answer.conflict?{...before,...answer.state}:before);
      if(answer.error){
        fail(answer.error);
        if(answer.conflict){show(null);router.refresh()}
      }else show(null);
    }catch{set(before);fail("Сервер не подтвердил запись. Обновите значения перед повтором.")}
    finally{locked.current=false;busy(false)}
  }
  const alert=error&&<div role="alert" className="err24">{error} <button className="underline" onClick={()=>{fail("");show(null);router.refresh()}}>Обновить</button></div>;
  const stats=<div className="stats24">
    <button onClick={()=>edit({kind:"ac"})}><b><Shield/>{c.ac}<Pencil/></b>Класс доспехов</button>
    <button onClick={()=>edit({kind:"speed"})}><b><Footprints/>{c.speed} фт<Pencil/></b>Скорость</button>
    <div><b><Award/>+{prof}</b>Бонус мастерства</div>
    <button aria-pressed={c.inspiration} onClick={()=>send("inspiration")}><b><Star fill={c.inspiration?"currentColor":"none"}/>{c.inspiration?"Есть":"Нет"}</b>Вдохновение</button>
  </div>;
  const meters=<div className="meters24">
    {c.hpMax?<Gauge name="Хиты" value={c.hpCurrent} max={c.hpMax} minus={()=>send("damage",{amount:"1"})} plus={()=>send("heal",{amount:"1"})} edit={()=>open("hp")}/>:<button className="row24" onClick={()=>edit({kind:"health"})}>Указать хиты →</button>}
    {c.usesMagic&&(c.manaMax?<Gauge mana name="Мана" value={c.mana} max={c.manaMax} minus={()=>send("spend-mana",{amount:"1"})} plus={()=>send("restore-mana",{amount:"1"})} edit={()=>open("mana")}/>:<button className="row24 mana25" onClick={()=>edit({kind:"mana"})}>Указать ману →</button>)}
    <div className="status24">
      {!!c.hpMax&&<button onClick={()=>open("temp")}>Врем. хиты <b>{c.hpTemp}</b></button>}
      <button onClick={()=>open("conditions")}>{[...c.conditions,c.usesMagic&&c.concentration].filter(Boolean).join(" · ")||"Состояния"}</button>
    </div>
    {!!c.hpMax&&c.hpCurrent===0&&<div className="space-y-2">
      <strong>Спасброски от смерти</strong>
      <p>Успехи {c.deathSuccesses}/3 · Провалы {c.deathFailures}/3</p>
      <div className="flex flex-wrap gap-2">
        {c.deathFailures<3&&c.deathSuccesses<3?<><button className="btn24" onClick={()=>send("death-success")}>+ Успех</button>
        <button className="btn24" onClick={()=>send("death-failure")}>+ Провал</button></>:<span>{c.deathSuccesses===3?"Стабилен":"Три провала"}</span>}
        <button className="btn24" onClick={()=>send("death-reset")}>Сбросить</button>
      </div>
    </div>}
  </div>;
  const combat=<dl className="combat24" aria-label="Боевые показатели">
    <div><dt>Инициатива</dt><dd>{formatModifier(abilityModifier(c.abilities.dex))}</dd></div>
    <div><dt>Пассивное восприятие</dt><dd>{passivePerception(c.abilities,c.skillProfs,prof)}</dd></div>
    <div><dt><button onClick={()=>edit({kind:"combat"})}>Кости хитов <Pencil className="inline" size={12}/></button></dt><dd>{c.hitDice || "—"}</dd></div>
    <div><dt><button onClick={()=>edit({kind:"combat"})}>Тёмное зрение <Pencil className="inline" size={12}/></button></dt><dd>{c.darkvision ? c.darkvision+" фт." : "—"}</dd></div>
    {c.exhaustion>0&&<div><dt>Истощение</dt><dd>{c.exhaustion}</dd></div>}
  </dl>;
  const counters=<section id="counters25" className="paper24 pad24">
    <div className="flex items-center justify-between gap-1 flex-wrap"><h2>Мои счётчики</h2>
      <button className="touch24" onClick={()=>open("counter")}>＋ Добавить</button></div>
    {!c.counters.length&&<p>Здесь можно считать стрелы, зелья или приёмы.</p>}
    {c.counters.slice(0,sheet?undefined:2).map(v=><div key={v.id}>
      <Gauge name={v.name} value={v.current} max={v.max} counter edit={()=>open("counter",v)}
       plus={()=>send("counter-change",{counter:v.id,current:String(v.current+1)})}
       minus={()=>send("counter-change",{counter:v.id,current:String(v.current-1)})}/>
      {sheet&&<div className="flex items-center justify-end gap-2 border-b border-line pb-2 mb-2">
        <small className="mr-auto">{restoration[v.reset]}</small>
        <button className="btn24" onClick={()=>open("counter",v)}>Изменить</button>
      </div>}
    </div>)}
    {!sheet&&c.counters.length>2&&<Link className="row24" href={game+"?tab=resources"}>Все счётчики ({c.counters.length}) →</Link>}
  </section>;
  const restText=(kind:"short"|"long")=>rested(c.counters,kind).flatMap((v,i)=>c.counters[i].current===v.current?[]:[v.name+" → "+v.current]).join(", ");
  const navigation=c.usesMagic&&<nav className="tabs24" aria-label="Разделы игрового листа">
          {tabs.map(t=><button type="button" key={t} aria-current={tab===t?"page":undefined}
            onClick={()=>{if(t!==tab)markEdit(undefined);go(t);window.scrollTo(0,0)}}>{t}</button>)}
        </nav>;
  const feedback=pending?<><ProgressLine/><span className="save24" role="status">Сохраняем…</span></>:alert;
  return <div className={sheet?"playing24":"hero24"}>
    {!modal&&feedback}
    {notice&&<div className="save24" role="status">{notice}</div>}
    <fieldset disabled={pending||!!editor} className="min-w-0 space-y-3">
    {!sheet?<><section className="paper24 active24">
      <div className="portrait24">
        {c.portraitUrl?<img alt="" src={c.portraitUrl} loading="lazy" decoding="async" fetchPriority="high"/>:<span aria-hidden>{c.name[0]}</span>}
        <div><h2>{c.name}</h2><p>{[c.race,c.charClass,c.level+" ур."].filter(Boolean).join(" · ")}</p></div>
      </div>
      <div className="main24">
        {stats}{meters}{combat}
        <div className="hero-actions24">
          <Link className="btn24 primary24" href={game}><BookOpen size={16}/>Игровой лист</Link>
          <Link className="btn24" href="/heroes">Мои герои</Link>
          <Link className="btn24" aria-label="Профиль героя" href={game+"?profile=1"}><Pencil size={16}/></Link>
        </div>
      </div>
    </section>{counters}</>:<>
      {compact&&tab==="Лист"&&<button className={"summary24"+(c.usesMagic?" withTabs25":"")} onClick={()=>window.scrollTo(0,0)} aria-label="К ресурсам героя">
        <span>{c.name}</span><b>Хиты {c.hpMax?c.hpCurrent+"/"+c.hpMax:"—"}</b>
        {c.usesMagic&&<b>Мана {c.mana}/{c.manaMax}</b>} ↑
      </button>}
      {c.usesMagic&&<div className="mobileNav25">{navigation}</div>}
      <section className={"paper24 sticky24 "+(tab==="Магия"?"castingCard25":"")}>
        <div className="flex items-center justify-between gap-2 pad24">
          <div className="min-w-0"><h1>{c.name}</h1>
          <p className="text-sm">{[c.race,c.charClass,c.level+" ур."].filter(Boolean).join(" · ")}</p>
          <small>{sheet.isHidden?"Скрыт от группы":sheet.shareSheet?"Группе открыт лист":"Группе открыта карточка"}</small></div>
          <button onClick={()=>edit({kind:"profile"})} className="btn24">Профиль героя</button>
        </div>
        {tab==="Магия"&&<button className="manaName25" aria-label="Открыть профиль героя" onClick={()=>edit({kind:"profile"})}>{c.name} <Pencil size={12}/></button>}
        {stats}{meters}{combat}
        {navigation}
      </section>
      <div className="space-y-3 min-w-0">
        {tab==="Лист"&&<><CharacterSheet character={sheet} edit={edit} onCheck={()=>open("check")}>
          {counters}
          <div className="paper24 pad24 flex flex-wrap items-center justify-between gap-2">
            <span>Кости хитов · {c.level-c.hitDiceSpent}/{c.level}</span>
            <button type="button" className="btn24" onClick={()=>open("rest")}>Отдых</button>
          </div>
        </CharacterSheet>
        <section className="paper24 pad24"><div className="heading24"><h2>Личные заметки</h2>
          <button className="touch24" onClick={()=>edit({kind:"notes"})}>Изменить</button></div>
          <p className="whitespace-pre-wrap">{sheet.notes||"Заметок пока нет."}</p></section></>}
        {tab==="Магия"&&c.usesMagic&&<SpellBook c={sheet} edit={edit} lastEdit={lastEdit}
          concentrate={concentration=>send("concentration",{concentration})}/>}
      </div>
    </>}
    </fieldset>
    {editor&&<SheetEditor target={editor} hero={c} sheet={sheet} close={()=>setEditor(null)} saved={saved}/>}
    {modal&&<Dialog close={()=>open(null)} title={({hp:"Хиты",mana:"Мана",temp:"Временные хиты",counter:editing?"Изменить счётчик":"Новый счётчик",conditions:"Состояния",rest:"Отдых",check:"Проверка"})[modal]}>
      <fieldset disabled={pending} className="space-y-3 min-w-0">
        {feedback}
        {(["hp","mana","temp"].includes(modal))&&<>
          {modal!=="temp"&&<button className="touch24" onClick={()=>edit({kind:hp?"health":"mana"})}>Изменить текущее значение и максимум →</button>}
          <label>{modal==="temp"?"Новое количество":"На сколько изменить?"}<input className="field24" type="number" min={0} max={9999} inputMode="numeric" value={amount} onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/></label>
          <div className="flex flex-wrap gap-2">{[1,2,3,5,10].map(v=><button className="btn24" key={v} onClick={()=>change(String(v))}>{v}</button>)}</div>
          {modal==="temp"?<button className="btn24 primary24" onClick={()=>send("temp",{amount})}>Установить {amount}</button>:<>
            <button className="btn24 primary24 w-full" disabled={n<=0||(!hp&&n>available)} onClick={()=>send(hp?"damage":"spend-mana",{amount})}>
              {hp?"Урон":"Потратить"} · {current} → {Math.max(0,current-Math.max(0,n-(hp?c.hpTemp:0)))}
              {hp&&c.hpTemp>0?" · врем. "+Math.max(0,c.hpTemp-n):""}</button>
            <button className="btn24 w-full" disabled={n<=0||(!hp&&n+current>limit)} onClick={()=>send(hp?"heal":"restore-mana",{amount})}>
              {hp?"Лечение":"Восстановить"} · {current} → {Math.min(limit,current+n)}</button>
          </>}
        </>}
        {modal==="counter"&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();send("counter-save",Object.fromEntries(new FormData(e.currentTarget)) as Operation)}}>
          <input name="counter" type="hidden" value={editing?.id??""}/>
          <label>Название<input name="name" className="field24" required maxLength={60} placeholder="Стрелы" defaultValue={editing?.name}/></label>
          <label>Сейчас<input name="current" type="number" className="field24" inputMode="numeric" min={0} max={9999} required defaultValue={editing?.current??0}/></label>
          <label>Максимум<input name="max" type="number" className="field24" placeholder="Без предела" inputMode="numeric" min={1} max={9999} defaultValue={editing?.max??""}/></label>
          <label>Восстановление<select className="field24" name="reset" defaultValue={editing?.reset??"manual"}>{Object.entries(restoration).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
          <div className="flex flex-wrap gap-2">
            <button className="btn24 primary24">Сохранить</button>
            {editing&&<ConfirmDeleteButton className="btn24 delete24" kind="counter" objectName={editing.name}
              onConfirm={()=>send("counter-remove",{counter:editing.id})}>Удалить</ConfirmDeleteButton>}
          </div>
        </form>}
        {modal==="conditions"&&<>
          <form onSubmit={e=>{e.preventDefault();send("conditions",{conditions:String(new FormData(e.currentTarget).get("names"))})}}>
            <label>Состояния через запятую<input className="field24" name="names" defaultValue={c.conditions.join(", ")}/></label><button className="btn24 mt-2">Сохранить состояния</button>
          </form>
          {c.usesMagic&&<form onSubmit={e=>{e.preventDefault();send("concentration",{concentration:String(new FormData(e.currentTarget).get("spell"))})}}>
            <label>Концентрация<input className="field24" name="spell" maxLength={120} defaultValue={c.concentration} placeholder="Оставьте пустым, чтобы снять"/></label><button className="btn24 mt-2">Обновить концентрацию</button>
          </form>}
        </>}
        {modal==="check"&&sheet&&<Roll c={sheet}/>}
        {modal==="rest"&&<>
          <p>Кости хитов · {c.level-c.hitDiceSpent}/{c.level}</p>
          <form className="space-y-2" onSubmit={e=>{e.preventDefault();send("short-rest",Object.fromEntries(new FormData(e.currentTarget)) as Operation)}}>
            <label>Потрачено костей<input name="dice" className="field24" type="number" min="0" max={c.level-c.hitDiceSpent} defaultValue="0"/></label>
            <label>Лечение по броскам<input name="healing" className="field24" type="number" min="0" max="9999" defaultValue="0"/></label>
            <p>{restText("short")}</p><button className="btn24">Короткий отдых</button>
          </form>
          <p>Хиты → {c.hpMax}, временные → 0, кости → {c.level}, истощение → {Math.max(0,c.exhaustion-1)}. {restText("long")}</p>
          <button className="btn24" onClick={()=>send("long-rest")}>Длинный отдых</button>
          {c.usesMagic&&<p>Мана восстанавливается вручную.</p>}
        </>}
      </fieldset>
    </Dialog>}
  </div>
}
