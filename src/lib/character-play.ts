import {rested,restoration, type Counter} from "./resources";
import type { Character } from "../db/schema";

type PlayFields = Pick<Character, "hpCurrent"|"hpTemp"|"mana"|"counters"|"inspiration"|"conditions"|"concentration"|"deathSuccesses"|"deathFailures"|"hitDiceSpent"|"exhaustion">;
type PlayResult = { ok: true; patch: Partial<PlayFields> } | { ok: false; error: string };
const fail = (error: string): PlayResult => ({ok:false,error});
const boundedInt = (raw: unknown, min: number, max: number) => {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
};
export type PlayState = PlayFields & Pick<Character, "level"|"hpMax"|"manaMax"|"usesMagic"|"revision"|"draftStep"|"id"|"ac"|"speed">;
export function playPatch(c: PlayState, fields: Record<string, unknown>, newId=()=>crypto.randomUUID() as string): PlayResult {
  const op = fields.op;
  const amount = boundedInt(fields.amount, 0, 9999);
  let patch: Partial<PlayFields> = {};
  if (c.draftStep) return fail("Сначала завершите создание героя.");
  if (!c.hpMax && ["damage","heal","death-success","death-failure","death-reset","temp"].includes(String(op)))
    return fail("Сначала укажите максимум хитов.");
  switch (op) {
    case "damage":
      if (!amount) return fail("Укажите положительный урон.");
      patch = {hpTemp: Math.max(0,c.hpTemp-amount), hpCurrent:Math.max(0,c.hpCurrent-Math.max(0,amount-c.hpTemp))};
      if (c.usesMagic && c.hpCurrent > 0 && patch.hpCurrent === 0) patch.concentration = "";
      break;
    case "heal":
      if (!amount) return fail("Укажите величину лечения.");
      patch = {hpCurrent: Math.min(c.hpMax,c.hpCurrent+amount)};
      if ((patch.hpCurrent ?? 0) > 0) Object.assign(patch,{deathSuccesses:0,deathFailures:0});
      break;
    case "temp":
      if (amount === null) return fail("Укажите временные хиты.");
      patch = {hpTemp:amount}; break;
    case "spend-mana": case "restore-mana": {
      if(!c.usesMagic || !amount || !c.manaMax) return fail("Проверьте настройки и количество маны.");
      const mana=c.mana+(op==="spend-mana"?-amount:amount);
      if(mana<0 || mana>c.manaMax) return fail("Количество маны выходит за пределы шкалы.");
      patch={mana}; break;
    }
    case "counter-save": case "counter-remove": case "counter-up": case "counter-down": case "counter-change": {
      const counters=[...c.counters];
      const index=counters.findIndex(x=>x.id===fields.counter);
      if(index<0 && (op!=="counter-save" || fields.counter)) return fail("Счётчик недоступен.");
      const item=counters[index];
      if(op==="counter-save") {
        const name=typeof fields.name==="string"?fields.name.trim():"";
        const max=fields.max===""?null:boundedInt(fields.max,1,9999);
        const current=boundedInt(fields.current,0,max??9999);
        if(!name||name.length>60||current===null||(max===null&&fields.max!=="")||
          typeof fields.reset!=="string"||!Object.hasOwn(restoration,fields.reset)||
          (max===null&&fields.reset!=="manual")) return fail("Проверьте название, остаток и предел. Автовосстановлению нужен предел.");
        if(!item && counters.length>=40) return fail("Максимум 40 счётчиков на героя.");
        counters[index<0?counters.length:index]={id:item?.id??newId(),name,max,current,reset:fields.reset as Counter["reset"]};
      } else if(op==="counter-remove") counters.splice(index,1);
      else if(op==="counter-change"){
        const current=boundedInt(fields.current,0,item.max??9999);
        if(current===null) return fail("Проверьте новое значение.");
        counters[index]={...item,current};
      } else {
        const target=index+(op==="counter-up"?-1:1);
        if(!counters[target]) return fail("Счётчик уже на краю списка.");
        [counters[index],counters[target]]=[counters[target],item];
      }
      patch={counters}; break;
    }
    case "inspiration": patch = {inspiration:!c.inspiration}; break;
    case "conditions": {
      const conditions = typeof fields.conditions === "string" ? fields.conditions.split(",").map(x=>x.trim()).filter(Boolean) : [];
      if (conditions.length > 30 || conditions.some(x=>x.length>80)) return fail("Слишком много состояний или слишком длинное название.");
      patch = {conditions:[...new Set(conditions)]}; break;
    }
    case "concentration":
      if (!c.usesMagic || typeof fields.concentration !== "string" || fields.concentration.length > 120) return fail("Название концентрации — до 120 символов.");
      patch = {concentration:fields.concentration.trim()}; break;
    case "death-success": case "death-failure":
      if (c.hpCurrent > 0 || c.deathSuccesses >= 3 || c.deathFailures >= 3) return fail("Спасброски отмечаются при 0 HP до трёх успехов или провалов.");
      patch = op==="death-success"?{deathSuccesses:c.deathSuccesses+1}:{deathFailures:c.deathFailures+1}; break;
    case "death-reset": patch = {deathSuccesses:0,deathFailures:0}; break;
    case "short-rest": {
      const dice = boundedInt(fields.dice,0,c.level-c.hitDiceSpent);
      const healing = boundedInt(fields.healing,0,9999);
      if (c.hpCurrent <= 0 || dice===null || healing===null || (healing>0 && dice===0)) return fail("Укажите потраченные кости и полученное лечение; отдых требует хотя бы 1 HP.");
      patch = {counters:rested(c.counters,"short"),hitDiceSpent:c.hitDiceSpent+dice,hpCurrent:Math.min(c.hpMax,c.hpCurrent+healing)}; break;
    }
    case "long-rest":
      if (c.hpCurrent <= 0) return fail("Для продолжительного отдыха нужен хотя бы 1 HP.");
      patch = {hpCurrent:c.hpMax,hpTemp:0,hitDiceSpent:0,counters:rested(c.counters,"long"),exhaustion:Math.max(0,c.exhaustion-1),deathSuccesses:0,deathFailures:0}; break;
    default: return fail("Неизвестное действие.");
  }
  return {ok:true,patch};
}
