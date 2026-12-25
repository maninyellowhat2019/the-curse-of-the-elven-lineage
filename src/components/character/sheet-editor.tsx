"use client";
import {memo,useEffect,useRef,useState,type ReactNode} from "react";
import {X} from "lucide-react";
import {ConfirmDeleteButton} from "@/components/confirm-delete-button";
import {saveSection} from "@/lib/actions/sheet";
import {imageFileToDataUrl} from "@/lib/image";
import type {Character} from "@/db/schema";
import {SPELL_DESCRIPTION_LIMIT,TEXT_LIMIT} from "@/lib/character-input";
import {forGroup,type OwnerSheet,type Editor,type Change} from "@/lib/sheet";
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
function LimitedText({name,label,value,max}: {name:string;label:string;value:string;max:number}) {
  const [length,setLength] = useState(value.length);
  return <label>{label}
    <textarea className="field24" name={name} defaultValue={value} rows={4} maxLength={max}
      onChange={event => setLength(event.currentTarget.value.length)}/>
    <small className="block text-right text-muted">{length} / {max}</small>
  </label>;
}

function area(name:string,label:string,value="",max=TEXT_LIMIT) {
  return <LimitedText name={name} label={label} value={value} max={max}/>;
}

const GroupPreview = memo(function GroupPreview({original,level,usesMagic}: {
  original: OwnerSheet; level: number; usesMagic: boolean
}) {
  return <GroupSheet c={forGroup({...original,level,usesMagic})}/>;
});

function Profile({c: character,loading,prepared}:{c:OwnerSheet;loading:(x:boolean)=>void;prepared:(x:string|null)=>void}){
  const [profileDraft,setProfile]=useState(character),[error,setImageError]=useState("");
  const [expanded, setExpanded] = useState(false);
  const preview=useRef<HTMLDivElement>(null);
  const bind=(key:"name"|"race"|"charClass"|"publicName"|"publicBio")=>({
    className:"field24",name:key,value:profileDraft[key],onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>setProfile({...profileDraft,[key]:e.target.value})
  });
  const image=async(file:File)=>{
    setImageError("");loading(true);
    try{
      const data=await imageFileToDataUrl(file);
      setProfile(prev=>({...prev,portraitUrl:data}));prepared(data);
    }catch{setImageError("Не удалось обработать портрет. Выберите другое изображение.")}
    finally{loading(false)}
  };
  return <>
    <label className="share25">Показывать героя группе<input type="checkbox" name="visible" checked={!profileDraft.isHidden}
      onChange={e=>setProfile({...profileDraft,isHidden:!e.target.checked,shareSheet:e.target.checked&&profileDraft.shareSheet})}/></label>
    <label className="share25">Открыть игровой лист группе<input type="checkbox" name="shareSheet" disabled={profileDraft.isHidden}
      checked={profileDraft.shareSheet} onChange={e=>setProfile({...profileDraft,shareSheet:e.target.checked})}/></label>
    <p className="text-sm" aria-live="polite">{profileDraft.isHidden?"Другие игроки не увидят героя в «Персонажах».":profileDraft.shareSheet?
      "Все участники смогут читать лист, включая хиты, счётчики, снаряжение, деньги, атаки и заклинания. Редактировать его можете только вы.":
      "В «Персонажах» будут видны портрет, имя или псевдоним, раса, класс, уровень и биография для группы."} Личная биография и заметки всегда закрыты.</p>
    <button className="touch24 previewJump25" type="button" onClick={()=>preview.current?.scrollIntoView({block:"start"})}>К предпросмотру ↓</button>
    <div className="profileGrid25">
      <div className="space-y-3">
        <label className="upload25 btn24">{profileDraft.portraitUrl?"Сменить портрет":"Загрузить портрет"}<input className="sr-only" type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void image(f)}}/></label>
        {error&&<p role="alert">{error}</p>}
        {profileDraft.portraitUrl&&<ConfirmDeleteButton kind="portrait" objectName={profileDraft.name} className="btn24 delete24"
          onConfirm={()=>{setProfile({...profileDraft,portraitUrl:""});prepared("")}}>Убрать портрет</ConfirmDeleteButton>}
        <label>Имя героя<input {...bind("name")} required maxLength={80}/></label>
        <div className="fields25">
          <label>Раса<input {...bind("race")} maxLength={60}/></label>
          <label>Класс<input {...bind("charClass")} maxLength={60}/></label>
          <label>Уровень<input className="field24" type="number" inputMode="numeric" min={1} max={20} name="level" required defaultValue={profileDraft.level}
            onChange={e=>setProfile({...profileDraft,level:Number(e.target.value)})}/></label>
        </div>
        <label>Псевдоним для группы<input {...bind("publicName")} maxLength={80} placeholder="Вместо имени героя"/></label>
        <label>Биография для группы<textarea {...bind("publicBio")} rows={5} maxLength={TEXT_LIMIT}/></label>
        <details><summary className="touch24">Личные данные и настройки</summary>
          <div className="space-y-3">
            <label><input type="checkbox" name="usesMagic" checked={profileDraft.usesMagic} onChange={e=>setProfile({...profileDraft,usesMagic:e.target.checked})}/> Герой использует магию</label>
            <p className="text-sm">При отключении магии мана и заклинания сохранятся.</p>
            {area("bio","Личная биография",character.bio)}
            <div className="fields25">{line("age","Возраст",character.age,40)}{line("subclass","Подкласс",character.subclass,60)}
              {line("background","Предыстория",character.background)}{line("alignment","Мировоззрение",character.alignment,60)}
              {num("experience","Опыт",character.experience,999999)}</div>
            {area("appearance","Внешность",character.appearance)}{area("backstory","Личные качества",character.backstory)}
          </div>
        </details>
      </div>
      <div ref={preview} className="min-w-0 space-y-3">
        <b>{profileDraft.isHidden?"Предпросмотр · только для вас":"Так героя увидит группа"}</b>
        <div className="preview25">{profileDraft.portraitUrl?<img alt="Портрет" src={profileDraft.portraitUrl}/>:<div aria-hidden>☾</div>}
          <div className="pad24"><h2>{profileDraft.publicName.trim()||profileDraft.name}</h2><p>{[profileDraft.race,profileDraft.charClass,profileDraft.level+" ур."].filter(Boolean).join(" · ")}</p>
            <p className="mt-3 whitespace-pre-wrap">{profileDraft.publicBio}</p></div>
        </div>
        {profileDraft.shareSheet&&!profileDraft.isHidden&&<details onToggle={event=>setExpanded(event.currentTarget.open)}>
          <summary className="touch24">Посмотреть лист глазами группы</summary>
          {expanded && <GroupPreview original={character} level={profileDraft.level} usesMagic={profileDraft.usesMagic}/>}
        </details>}
      </div>
    </div>
  </>
}

function Override({c: character,attack}:{c:OwnerSheet;attack:boolean}){
  const prof=proficiencyBonus(character.level);
  const base=(attack?spellAttackBonus:spellSaveDc)(character.spellAbility,character.abilities,prof);
  const [value,setOverride]=useState(String((attack?character.spellAttackOverride:character.spellDcOverride)??""));
  return <>
    <label>{attack?"Итоговый бонус":"Своё значение"}<input name="override" type="text" inputMode="numeric" maxLength={5} className="field24"
      value={value} onChange={e=>setOverride(e.target.value)} onFocus={e=>e.target.select()} placeholder="Автоматически"/></label>
    <div className="flex flex-wrap gap-2">
      {attack&&<button type="button" className="btn24" aria-label="Изменить знак" onClick={()=>setOverride(/^[-−]/.test(value)?value.slice(1):"-"+value.replace(/^\+/,""))}>±</button>}
      <button type="button" className="btn24" onClick={()=>setOverride("")}>Вернуть авторасчёт</button></div>
    <p>{base===null?"Для авторасчёта выберите базовую характеристику.":"Расчётное значение · "+(attack?formatModifier(base):base)} Пустое поле включает авторасчёт.</p>
  </>
}

export function SheetEditor({target,hero,sheet,close,saved}:{target:Editor;hero:Basic;sheet?:OwnerSheet;close:()=>void;saved:(change:Change)=>void}){
  const dialog=useRef<HTMLDialogElement>(null),form=useRef<HTMLFormElement>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[conflict,setConflict]=useState(false);
  const [portrait,setPortrait]=useState<string|null>(null);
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
    setError("");setBusy(true);
    try{
      const result=await saveSection(data);
      if(result.change)saved(result.change);
      else {setError(result.error);setConflict(!!result.conflict)}
    }catch{setError("Нет подтверждения от сервера. Проверьте соединение и повторите.")}
    finally{setBusy(false)}
  }
  if(kind==="ac")body=num("ac","Класс доспехов",hero.ac,99);
  if(kind==="speed")body=num("speed","Скорость, фт.",hero.speed,999);
  if(kind==="combat")body=<>{line("hitDice","Кости хитов",hero.hitDice,20)}{num("darkvision","Тёмное зрение, фт.",hero.darkvision,999)}{num("exhaustion","Истощение",hero.exhaustion,6)}</>;
  if(kind==="health")body=<>{num("hpMax","Максимум хитов",hero.hpMax)}{num("hpCurrent","Текущие хиты",hero.hpCurrent)}</>;
  if(kind==="mana")body=<>{num("manaMax","Максимум маны",hero.manaMax)}{num("mana","Текущая мана",hero.mana)}</>;
  if(sheet){
    if(kind==="profile")body=<Profile c={sheet} loading={setLoading} prepared={setPortrait}/>;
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
      const attack=sheet.attacks[target.index];existing=attack?.name;
      body=<>{line("name","Название",attack?.name,80,true)}{line("bonus","Бонус атаки",attack?.bonus,20)}{line("damage","Урон",attack?.damage)}{area("notes","Личные заметки об атаке",attack?.notes,300)}</>;
    }
    if(target.kind==="spells"){
      const spell=sheet.spells[target.index];existing=spell?.name;
      body=<>{line("name","Название",spell?.name,80,true)}
        <div className="fields25">{num("level","Уровень · 0 для заговора",spell?.level??0,9)}{num("manaCost","Стоимость в мане",spell?.manaCost,9999,0,true)}</div>
        <small>0 — бесплатно. Если стоимость неизвестна, оставьте поле пустым.</small>
        <div className="fields25"><label>Школа<input className="field24" name="school" list="schools25" defaultValue={spell?.school} maxLength={40}/></label>
          <datalist id="schools25">{SPELL_SCHOOLS.map(v=><option key={v} value={v}/>)}</datalist>
          {line("castingTime","Время",spell?.castingTime,40)}{line("range","Дистанция",spell?.range,40)}
          {line("components","Компоненты",spell?.components,40)}{line("duration","Длительность",spell?.duration,60)}</div>
        {area("description","Описание",spell?.description,SPELL_DESCRIPTION_LIMIT)}</>;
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
