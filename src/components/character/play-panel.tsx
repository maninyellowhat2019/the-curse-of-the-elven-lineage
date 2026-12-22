"use client";
import {ActionProgress} from "@/components/navigation-progress";

import {useActionState,useState} from "react";
import {playCharacterAction} from "@/lib/actions/characters";
import type {Character} from "@/db/schema";
import {ABILITIES, SKILLS, abilityModifier, proficiencyBonus, saveModifier, skillModifier} from "@/lib/dnd";
const btn="min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm hover:border-accent/60 disabled:opacity-50";
const field="min-h-11 min-w-0 rounded-xl border border-line bg-panel-2 px-3 py-2 text-base";
type PlayView=Pick<Character,"id"|"revision"|"hpCurrent"|"hpMax"|"hpTemp"|"inspiration"|"conditions"|"concentration"|"deathSuccesses"|"deathFailures"|"spellSlots"|"spellSlotsUsed"|"level"|"hitDiceSpent"|"abilities"|"saveProfs"|"skillProfs">;
export function PlayPanel({c}:{c:PlayView}) {
  const [state,action,pending]=useActionState(playCharacterAction,{});
  const [roll,setRoll]=useState("");
  const [check,setCheck]=useState("a:str");
  const [mode,setMode]=useState("normal");
  const prof=proficiencyBonus(c.level);
  const options=[...ABILITIES.map(a=>({id:"a:"+a.key,label:a.label,mod:abilityModifier(c.abilities[a.key])})),...ABILITIES.map(a=>({id:"s:"+a.key,label:"Спасбросок: "+a.label,mod:saveModifier(c.abilities,c.saveProfs,a.key,prof)})),...SKILLS.map(s=>({id:"k:"+s.key,label:s.label,mod:skillModifier(c.abilities,c.skillProfs,s.key,prof)})),{id:"death",label:"Спасбросок от смерти (без модификатора)",mod:0}];
  function throwDice(){
    const a=1+Math.floor(Math.random()*20), b=1+Math.floor(Math.random()*20);
    const chosen=mode==="adv"?Math.max(a,b):mode==="dis"?Math.min(a,b):a;
    const opt=options.find(o=>o.id===check)!;
    setRoll(opt.label+": "+(mode==="normal"?a:a+" / "+b+" → "+chosen)+" "+(opt.mod>=0?"+":"−")+" "+Math.abs(opt.mod)+" = "+(chosen+opt.mod));
  }
  function button(op:string,label:string,disabled=false){return <button className={btn} name="op" value={op} disabled={pending||disabled}>{label}</button>}
  return <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5 space-y-4">
    <h2 className="folio-section-title font-serif text-xl font-semibold">Быстрые действия</h2>
    <form noValidate action={action} className="space-y-4"><ActionProgress/>
      <input type="hidden" name="id" value={c.id}/><input type="hidden" name="revision" value={c.revision}/>
      {state.error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-danger-ink">{state.error}</p>}
      {pending && <p role="status" className="text-sm text-muted">Сохраняем…</p>}
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-70">
        <div><p className="font-serif text-xl">Хиты: {c.hpCurrent}/{c.hpMax} <span className="text-sm text-muted">+{c.hpTemp} врем.</span></p>
          <div className="mt-2 flex flex-wrap gap-2"><input aria-label="Количество HP" className={field+" w-24"} type="number" min={0} max={9999} name="amount" defaultValue={1}/>{button("damage","Урон")}{button("heal","Лечение")}{button("temp","Временные HP")}</div>
          <p className="mt-1 text-xs text-muted">Временные HP заменяются указанным числом. Отдельно отметьте последствия урона при 0 HP.</p>
        </div>
        {Object.values(c.spellSlots).some(n=>n>0) && <div className="border-t border-line pt-3 space-y-2"><p className="font-medium">Ячейки заклинаний</p><div className="flex flex-wrap gap-2 text-sm">{Object.entries(c.spellSlots).filter(([,n])=>n>0).map(([k,n])=><span key={k} className="rounded-lg border border-line px-2 py-1">{k} ур.: {Math.max(0,n-(c.spellSlotsUsed[k]??0))}/{n}</span>)}</div><div className="flex flex-wrap gap-2"><select className={field} name="slot" aria-label="Уровень ячейки">{Object.entries(c.spellSlots).filter(([,n])=>n>0).map(([k])=><option key={k} value={k}>{k} уровень</option>)}</select>{button("spend-slot","Потратить")}{button("restore-slot","Восстановить")}</div></div>}
        <div className="border-t border-line pt-3">{button("inspiration",c.inspiration?"Потратить вдохновение":"Получить вдохновение")}</div>
        <details className="border-t border-line pt-3 space-y-2"><summary className="cursor-pointer font-medium">Состояния и концентрация {c.conditions.length?` · ${c.conditions.length}`:""}</summary>
          <div className="flex flex-wrap gap-2 items-end"><label className="flex-1 min-w-44 text-xs text-muted">Состояния (через запятую)<input key={c.conditions.join(",")} name="conditions" className={field+" block w-full"} defaultValue={c.conditions.join(", ")} /></label>{button("conditions","Сохранить состояния")}</div>
          <div className="flex flex-wrap gap-2 items-end"><label className="flex-1 min-w-44 text-xs text-muted">Концентрация (пусто — снять)<input key={c.concentration} name="concentration" className={field+" block w-full"} maxLength={120} defaultValue={c.concentration}/></label>{button("concentration","Сохранить")}</div>
        </details>
        <details className="border-t border-line pt-3 space-y-2" open={c.hpCurrent===0||undefined}><summary className="cursor-pointer font-medium">Спасброски от смерти</summary><p className="text-sm text-muted">Успехи: {c.deathSuccesses}/3 · Провалы: {c.deathFailures}/3 {c.deathSuccesses===3?" · Стабилен":c.deathFailures===3?" · Три провала":""}</p><div className="flex flex-wrap gap-2">{button("death-success","+ Успех",c.hpCurrent>0||c.deathSuccesses===3||c.deathFailures===3)}{button("death-failure","+ Провал",c.hpCurrent>0||c.deathSuccesses===3||c.deathFailures===3)}{button("death-reset","Сбросить")}</div></details>
        <details className="border-t border-line pt-3 space-y-2"><summary className="cursor-pointer font-medium">Отдых</summary><p className="text-sm text-muted">Осталось костей хитов: {Math.max(0,c.level-c.hitDiceSpent)}/{c.level}</p><div className="flex flex-wrap items-end gap-2"><label className="text-xs text-muted">Потрачено костей<input name="dice" type="number" min="0" max={Math.max(0,c.level-c.hitDiceSpent)} className={field+" block w-28"} defaultValue="0"/></label><label className="text-xs text-muted">Лечение по броскам<input name="healing" type="number" min="0" max="9999" className={field+" block w-28"} defaultValue="0"/></label>{button("short-rest","Короткий отдых")}</div>
          <button name="op" value="long-rest" className={btn} disabled={pending} onClick={e=>{if(!window.confirm("Восстановить HP, кости и обычные ячейки? Особые ресурсы учитываются вручную."))e.preventDefault()}}>Продолжительный отдых</button>
        </details>
      </fieldset>
    </form>
    <div className="border-t border-line pt-3 space-y-2"><p className="font-medium">Бросок d20</p><div className="flex flex-wrap gap-2"><select aria-label="Проверка" className={field+" w-full"} value={check} onChange={e=>setCheck(e.target.value)}>{options.map(o=><option key={o.id} value={o.id}>{o.label} ({o.mod>=0?"+":""}{o.mod})</option>)}</select><select aria-label="Режим броска" className={field+" flex-1"} value={mode} onChange={e=>setMode(e.target.value)}><option value="normal">Обычный</option><option value="adv">Преимущество</option><option value="dis">Помеха</option></select><button type="button" className={btn} onClick={throwDice}>Бросить</button></div>{roll&&<p role="status" className="rounded-xl bg-accent-soft p-3 font-medium text-accent">{roll}</p>}</div>
  </section>;
}
