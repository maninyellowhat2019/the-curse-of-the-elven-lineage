"use client";
import {useState} from "react";
import type {OwnerSheet} from "@/lib/sheet";
import {ABILITIES, SKILLS, abilityModifier, proficiencyBonus, saveModifier, skillModifier} from "@/lib/dnd";
const btn="min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm hover:border-accent/60 disabled:opacity-50";
const field="min-h-11 min-w-0 rounded-xl border border-line bg-panel-2 px-3 py-2 text-base";
export function Roll({c: character}:{c:OwnerSheet}){
  const [roll,setRoll]=useState("");
  const [check,setCheck]=useState("a:str");
  const [mode,setMode]=useState("normal");
  const prof=proficiencyBonus(character.level);
  const options=[...ABILITIES.map(a=>({id:"a:"+a.key,label:a.label,mod:abilityModifier(character.abilities[a.key])})),...ABILITIES.map(a=>({id:"s:"+a.key,label:"Спасбросок: "+a.label,mod:saveModifier(character.abilities,character.saveProfs,a.key,prof)})),...SKILLS.map(s=>({id:"k:"+s.key,label:s.label,mod:skillModifier(character.abilities,character.skillProfs,s.key,prof)})),{id:"death",label:"Спасбросок от смерти (без модификатора)",mod:0}];
  function throwDice(){
    const a=1+Math.floor(Math.random()*20), b=1+Math.floor(Math.random()*20);
    const chosen=mode==="adv"?Math.max(a,b):mode==="dis"?Math.min(a,b):a;
    const opt=options.find(o=>o.id===check)!;
    setRoll(opt.label+": "+(mode==="normal"?a:a+" / "+b+" → "+chosen)+" "+(opt.mod>=0?"+":"−")+" "+Math.abs(opt.mod)+" = "+(chosen+opt.mod));
  }
  return <div className="border-t border-line pt-3 space-y-2"><p className="font-medium">Бросок d20</p><div className="flex flex-wrap gap-2"><select aria-label="Проверка" className={field+" w-full"} value={check} onChange={e=>setCheck(e.target.value)}>{options.map(o=><option key={o.id} value={o.id}>{o.label} ({o.mod>=0?"+":""}{o.mod})</option>)}</select><select aria-label="Режим броска" className={field+" flex-1"} value={mode} onChange={e=>setMode(e.target.value)}><option value="normal">Обычный</option><option value="adv">Преимущество</option><option value="dis">Помеха</option></select><button type="button" className={btn} onClick={throwDice}>Бросить</button></div>{roll&&<p role="status" className="rounded-xl bg-accent-soft p-3 font-medium text-accent">{roll}</p>}</div>
;}
