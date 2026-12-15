import type { Character } from "../db/schema";

type PlayFields = Pick<Character, "hpCurrent"|"hpTemp"|"spellSlotsUsed"|"inspiration"|"conditions"|"concentration"|"deathSuccesses"|"deathFailures"|"hitDiceSpent"|"exhaustion">;
type PlayResult = { ok: true; patch: Partial<PlayFields> } | { ok: false; error: string };
const fail = (error: string): PlayResult => ({ok:false,error});
const boundedInt = (raw: unknown, min: number, max: number) => {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
};
export function playPatch(c: Character, fields: Record<string, unknown>): PlayResult {
  const op = fields.op;
  const amount = boundedInt(fields.amount, 0, 9999);
  let patch: Partial<PlayFields> = {};
  switch (op) {
    case "damage":
      if (!amount) return fail("Укажите положительный урон.");
      patch = {hpTemp: Math.max(0,c.hpTemp-amount), hpCurrent:Math.max(0,c.hpCurrent-Math.max(0,amount-c.hpTemp))};
      if (c.hpCurrent > 0 && patch.hpCurrent === 0) patch.concentration = "";
      break;
    case "heal":
      if (!amount) return fail("Укажите величину лечения.");
      patch = {hpCurrent: Math.min(c.hpMax,c.hpCurrent+amount)};
      if ((patch.hpCurrent ?? 0) > 0) Object.assign(patch,{deathSuccesses:0,deathFailures:0});
      break;
    case "temp":
      if (amount === null) return fail("Укажите временные хиты.");
      patch = {hpTemp:amount}; break;
    case "spend-slot": case "restore-slot": {
      const level = boundedInt(fields.slot,1,9);
      if (level === null) return fail("Выберите уровень ячейки.");
      const key = String(level), max = c.spellSlots[key] ?? 0, used = Math.min(max,c.spellSlotsUsed[key] ?? 0);
      if (op === "spend-slot" && used >= max || op === "restore-slot" && used === 0) return fail("Нет доступной ячейки для этого действия.");
      patch = {spellSlotsUsed:{...c.spellSlotsUsed,[key]:used+(op==="spend-slot"?1:-1)}}; break;
    }
    case "inspiration": patch = {inspiration:!c.inspiration}; break;
    case "conditions": {
      const conditions = typeof fields.conditions === "string" ? fields.conditions.split(",").map(x=>x.trim()).filter(Boolean) : [];
      if (conditions.length > 30 || conditions.some(x=>x.length>80)) return fail("Слишком много состояний или слишком длинное название.");
      patch = {conditions:[...new Set(conditions)]}; break;
    }
    case "concentration":
      if (typeof fields.concentration !== "string" || fields.concentration.length > 120) return fail("Название концентрации — до 120 символов.");
      patch = {concentration:fields.concentration.trim()}; break;
    case "death-success": case "death-failure":
      if (c.hpCurrent > 0 || c.deathSuccesses >= 3 || c.deathFailures >= 3) return fail("Спасброски отмечаются при 0 HP до трёх успехов или провалов.");
      patch = op==="death-success"?{deathSuccesses:c.deathSuccesses+1}:{deathFailures:c.deathFailures+1}; break;
    case "death-reset": patch = {deathSuccesses:0,deathFailures:0}; break;
    case "short-rest": {
      const dice = boundedInt(fields.dice,0,c.level-c.hitDiceSpent);
      const healing = boundedInt(fields.healing,0,9999);
      if (c.hpCurrent <= 0 || dice===null || healing===null || (healing>0 && dice===0)) return fail("Укажите потраченные кости и полученное лечение; отдых требует хотя бы 1 HP.");
      patch = {hitDiceSpent:c.hitDiceSpent+dice,hpCurrent:Math.min(c.hpMax,c.hpCurrent+healing)}; break;
    }
    case "long-rest":
      if (c.hpCurrent <= 0) return fail("Для продолжительного отдыха нужен хотя бы 1 HP.");
      patch = {hpCurrent:c.hpMax,hpTemp:0,hitDiceSpent:0,spellSlotsUsed:{},exhaustion:Math.max(0,c.exhaustion-1),deathSuccesses:0,deathFailures:0}; break;
    default: return fail("Неизвестное действие.");
  }
  return {ok:true,patch};
}
