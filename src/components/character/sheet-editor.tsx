"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {X} from "lucide-react";
import {ConfirmDeleteButton} from "@/components/confirm-delete-button";
import {saveSection} from "@/lib/actions/sheet";
import {imageFileToDataUrl} from "@/lib/image";
import type {Character} from "@/db/schema";
import {forGroup,type Editor,type Change} from "@/lib/sheet";
import {ABILITIES,SKILLS,COINS,proficiencyBonus,spellSaveDc,spellAttackBonus,formatModifier,SPELL_SCHOOLS} from "@/lib/dnd";
import {GroupSheet} from "./character-sheet";

const titles={ac:"Класс доспехов",speed:"Скорость",health:"Хиты",mana:"Мана",profile:"Профиль героя",combat:"Боевые показатели",
  features:"Умения и черты",notes:"Личные заметки",equipment:"Снаряжение и деньги",magic:"Базовая характеристика",
  dc:"Спасбросок заклинаний",bonus:"Бонус к атаке заклинаниями",ability:"Характеристика",spells:"Заклинание",attacks:"Атака"};
type Basic=Pick<Character,"id"|"revision"|"name"|"level"|"hpCurrent"|"hpMax"|"mana"|"manaMax"|"ac"|"speed"|"hitDice"|"darkvision"|"exhaustion">;

function num(name:string,label:string,value:number|null|undefined,max=9999,min=0,optional=false){
  return <label>{label}<input className="field24" name={name} defaultValue={value??""} type="number" step={1} min={min} max={max}
    inputMode="numeric" required={!optional} onFocus={e=>e.target.select()}/></label>
}
function line(name:string,label:string,value="",max=80,required=false){
  return <label>{label}<input className="field24" name={name} defaultValue={value} maxLength={max} required={required}/></label>
}
function area(name:string,label:string,value="",max=20000){
  return <label>{label}<textarea className="field24" name={name} defaultValue={value} rows={4} maxLength={max}/></label>
}

function Profile({c,loading,prepared}:{c:Character;loading:(x:boolean)=>void;prepared:(x:string|null)=>void}){
  const [p,set]=useState(c),[error,fail]=useState("");
  const preview=useRef<HTMLDivElement>(null);
  const bind=(key:"name"|"race"|"charClass"|"publicName"|"publicBio")=>({
    className:"field24",name:key,value:p[key],onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>set({...p,[key]:e.target.value})
  });
  const image=async(file:File)=>{
    fail("");loading(true);
    try{
      const data=await imageFileToDataUrl(file);
      set(prev=>({...prev,portraitUrl:data}));prepared(data);
    }catch{fail("Не удалось обработать портрет. Выберите другое изображение.")}
    finally{loading(false)}
  };
  return <>
    <label className="share25">Показывать героя группе<input type="checkbox" name="visible" checked={!p.isHidden}
      onChange={e=>set({...p,isHidden:!e.target.checked,shareSheet:e.target.checked&&p.shareSheet})}/></label>
    <label className="share25">Открыть игровой лист группе<input type="checkbox" name="shareSheet" disabled={p.isHidden}
      checked={p.shareSheet} onChange={e=>set({...p,shareSheet:e.target.checked})}/></label>
    <p className="text-sm" aria-live="polite">{p.isHidden?"Другие игроки не увидят героя в «Персонажах».":p.shareSheet?
      "Все участники смогут читать лист, включая хиты, счётчики, снаряжение, деньги, атаки и заклинания. Редактировать его можете только вы.":
      "В «Персонажах» будут видны портрет, имя или псевдоним, раса, класс, уровень и биография для группы."} Личная биография и заметки всегда закрыты.</p>
    <button className="touch24 previewJump25" type="button" onClick={()=>preview.current?.scrollIntoView({block:"start"})}>К предпросмотру ↓</button>
    <div className="profileGrid25">
      <div className="space-y-3">
        <label className="upload25 btn24">{p.portraitUrl?"Сменить портрет":"Загрузить портрет"}<input className="sr-only" type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void image(f)}}/></label>
        {error&&<p role="alert">{error}</p>}
        {p.portraitUrl&&<ConfirmDeleteButton kind="portrait" objectName={p.name} className="btn24 delete24"
          onConfirm={()=>{set({...p,portraitUrl:""});prepared("")}}>Убрать портрет</ConfirmDeleteButton>}
        <label>Имя героя<input {...bind("name")} required maxLength={80}/></label>
        <div className="fields25">
          <label>Раса<input {...bind("race")} maxLength={60}/></label>
          <label>Класс<input {...bind("charClass")} maxLength={60}/></label>
          <label>Уровень<input className="field24" type="number" inputMode="numeric" min={1} max={20} name="level" required defaultValue={p.level}
            onChange={e=>set({...p,level:Number(e.target.value)})}/></label>
        </div>
        <label>Псевдоним для группы<input {...bind("publicName")} maxLength={80} placeholder="Вместо имени героя"/></label>
        <label>Биография для группы<textarea {...bind("publicBio")} rows={5} maxLength={20000}/></label>
        <details><summary className="touch24">Личные данные и настройки</summary>
          <div className="space-y-3">
            <label><input type="checkbox" name="usesMagic" checked={p.usesMagic} onChange={e=>set({...p,usesMagic:e.target.checked})}/> Герой использует магию</label>
            <p className="text-sm">При отключении магии мана и заклинания сохранятся.</p>
            {area("bio","Личная биография",c.bio)}
            <div className="fields25">{line("age","Возраст",c.age,40)}{line("subclass","Подкласс",c.subclass,60)}
              {line("background","Предыстория",c.background)}{line("alignment","Мировоззрение",c.alignment,60)}
              {num("experience","Опыт",c.experience,999999)}</div>
            {area("appearance","Внешность",c.appearance)}{area("backstory","Личные качества",c.backstory)}
          </div>
        </details>
      </div>
      <div ref={preview} className="min-w-0 space-y-3">
        <b>{p.isHidden?"Предпросмотр · только для вас":"Так героя увидит группа"}</b>
        <div className="preview25">{p.portraitUrl?<img alt="Портрет" src={p.portraitUrl}/>:<div aria-hidden>☾</div>}
          <div className="pad24"><h2>{p.publicName.trim()||p.name}</h2><p>{[p.race,p.charClass,p.level+" ур."].filter(Boolean).join(" · ")}</p>
            <p className="mt-3 whitespace-pre-wrap">{p.publicBio}</p></div>
        </div>
        {p.shareSheet&&!p.isHidden&&<details><summary className="touch24">Посмотреть лист глазами группы</summary><GroupSheet c={forGroup(p)}/></details>}
      </div>
    </div>
  </>
}

function Override({c,attack}:{c:Character;attack:boolean}){
  const prof=proficiencyBonus(c.level);
  const base=(attack?spellAttackBonus:spellSaveDc)(c.spellAbility,c.abilities,prof);
  const [value,set]=useState(String((attack?c.spellAttackOverride:c.spellDcOverride)??""));
  return <>
    <label>{attack?"Итоговый бонус":"Своё значение"}<input name="override" type="text" inputMode="numeric" maxLength={5} className="field24"
      value={value} onChange={e=>set(e.target.value)} onFocus={e=>e.target.select()} placeholder="Автоматически"/></label>
    <div className="flex flex-wrap gap-2">
      {attack&&<button type="button" className="btn24" aria-label="Изменить знак" onClick={()=>set(/^[-−]/.test(value)?value.slice(1):"-"+value.replace(/^\+/,""))}>±</button>}
      <button type="button" className="btn24" onClick={()=>set("")}>Вернуть авторасчёт</button></div>
    <p>{base===null?"Для авторасчёта выберите базовую характеристику.":"Расчётное значение · "+(attack?formatModifier(base):base)} Пустое поле включает авторасчёт.</p>
  </>
}

export function SheetEditor({target,hero,sheet,close,saved}:{target:Editor;hero:Basic;sheet?:Character;close:()=>void;saved:(change:Change)=>void}){
  const dialog=useRef<HTMLDialogElement>(null),form=useRef<HTMLFormElement>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,fail]=useState(""),[conflict,stale]=useState(false);
  const [portrait,prepared]=useState<string|null>(null);
  const [version]=useState(hero.revision);
  const kind=target.kind;
  let title=titles[kind],body:ReactNode,existing:string|undefined;
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[]);
  async function submit(remove=false){
    if(busy||loading||!form.current)return;
    const data=new FormData(form.current);
    data.set("section",kind);data.set("id",hero.id);data.set("revision",String(version));
    if(portrait!==null)data.set("portrait",portrait);
    if(remove)data.set("remove","on");
    if("index" in target){
      data.set("index",String(target.index));
      if(existing===undefined)data.set("append","on");
    }
    fail("");setBusy(true);
    try{
      const result=await saveSection(data);
      if(result.change)saved(result.change);
      else {fail(result.error);stale(!!result.conflict)}
    }catch{fail("Нет подтверждения от сервера. Проверьте соединение и повторите.")}
    finally{setBusy(false)}
  }
  if(kind==="ac")body=num("ac","Класс доспехов",hero.ac,99);
  if(kind==="speed")body=num("speed","Скорость, фт.",hero.speed,999);
  if(kind==="combat")body=<>{line("hitDice","Кости хитов",hero.hitDice,20)}{num("darkvision","Тёмное зрение, фт.",hero.darkvision,999)}{num("exhaustion","Истощение",hero.exhaustion,6)}</>;
  if(kind==="health")body=<>{num("hpMax","Максимум хитов",hero.hpMax)}{num("hpCurrent","Текущие хиты",hero.hpCurrent)}</>;
  if(kind==="mana")body=<>{num("manaMax","Максимум маны",hero.manaMax)}{num("mana","Текущая мана",hero.mana)}</>;
  if(sheet){
    if(kind==="profile")body=<Profile c={sheet} loading={setLoading} prepared={prepared}/>;
    if(kind==="features")body=<>{area("features","Умения",sheet.features)}{area("traits","Черты",sheet.traits)}</>;
    if(kind==="equipment")body=<>{area("equipment","Снаряжение",sheet.equipment)}<div className="fields25">{COINS.map(v=><div key={v.key}>{num(v.key,v.title,sheet.coins[v.key]??0,9999999)}</div>)}</div></>;
    if(kind==="notes")body=area("notes","Только для вас",sheet.notes);
    if(kind==="dc"||kind==="bonus")body=<Override c={sheet} attack={kind==="bonus"}/>;
    if(kind==="magic")body=<label>Характеристика для заклинаний<select className="field24" name="spellAbility" defaultValue={sheet.spellAbility}>
      <option value="none">Не выбрана</option>{ABILITIES.map(a=><option key={a.key} value={a.key}>{a.label}</option>)}</select></label>;
    if(target.kind==="ability"){
      const key=target.key;
      title=ABILITIES.find(a=>a.key===key)!.label;
      body=<><input type="hidden" name="key" value={key}/>{num("score","Значение характеристики",sheet.abilities[key],30,1)}
        <label><input type="checkbox" name="save" defaultChecked={sheet.saveProfs.includes(key)}/> Владение спасброском</label>
        {SKILLS.filter(s=>s.ability===key).map(s=><label key={s.key}>{s.label}<select className="field24" name={s.key} defaultValue={sheet.skillProfs[s.key]??0}>
          <option value="0">Без владения</option><option value="1">Владение</option><option value="2">Экспертиза</option></select></label>)}</>;
    }
    if(target.kind==="attacks"){
      const a=sheet.attacks[target.index];existing=a?.name;
      body=<>{line("name","Название",a?.name,80,true)}{line("bonus","Бонус атаки",a?.bonus,20)}{line("damage","Урон",a?.damage)}{area("notes","Личные заметки об атаке",a?.notes,300)}</>;
    }
    if(target.kind==="spells"){
      const s=sheet.spells[target.index];existing=s?.name;
      body=<>{line("name","Название",s?.name,80,true)}
        <div className="fields25">{num("level","Уровень · 0 для заговора",s?.level??0,9)}{num("manaCost","Стоимость в мане",s?.manaCost,9999,0,true)}</div>
        <small>0 — бесплатно. Если стоимость неизвестна, оставьте поле пустым.</small>
        <div className="fields25"><label>Школа<input className="field24" name="school" list="schools25" defaultValue={s?.school} maxLength={40}/></label>
          <datalist id="schools25">{SPELL_SCHOOLS.map(v=><option key={v} value={v}/>)}</datalist>
          {line("castingTime","Время",s?.castingTime,40)}{line("range","Дистанция",s?.range,40)}
          {line("components","Компоненты",s?.components,40)}{line("duration","Длительность",s?.duration,60)}</div>
        {area("description","Описание",s?.description,4000)}</>;
    }
  }
  return <dialog className={"dialog24 paper24 edit25 "+(kind==="profile"?"wide25":"")} ref={dialog} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <div className="heading24"><h2>{title}</h2><button className="btn24" aria-label="Закрыть" disabled={busy} onClick={close}><X size={16}/></button></div>
    <form ref={form} onKeyDown={e=>{if(e.key==="Enter"&&e.target instanceof HTMLInputElement&&e.target.type==="search")e.preventDefault()}} onSubmit={e=>{e.preventDefault();void submit()}}>
      <fieldset disabled={busy||loading} className="space-y-3 min-w-0">{body}</fieldset>
      <footer>
        {error&&<div role="alert" className="err24">{error} {conflict&&<a href={"/game/"+hero.id} target="_blank" rel="noopener" className="underline">Открыть свежий лист отдельно</a>}</div>}
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {existing!==undefined&&<ConfirmDeleteButton className="btn24 delete24 mr-auto" disabled={busy} kind={kind==="attacks"?"attack":"spell"} objectName={existing} onConfirm={()=>submit(true)}>Удалить</ConfirmDeleteButton>}
          <button type="button" className="btn24" disabled={busy} onClick={close}>Отмена</button>
          <button className="btn24 primary24" disabled={loading||busy||conflict}>{busy?"Сохраняем…":loading?"Готовим портрет…":"Сохранить"}</button>
        </div>
      </footer>
    </form>
  </dialog>
}
