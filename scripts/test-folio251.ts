import { parseNoteInput, NOTE_BODY_LIMIT } from "../src/lib/note-input";
import { parseItemInput, TEXT_LIMIT as ITEM_LIMIT } from "../src/lib/item-input";

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { MAX_ATTACKS, MAX_SPELLS, SPELL_DESCRIPTION_LIMIT, parseCharacterInput } from "../src/lib/character-input";
import { Invalid, parseSection } from "../src/lib/sheet-sections";
import { applyChange, ownerKeys, sharedKeys, magicKeys } from "../src/lib/sheet";
import { databaseFailure } from "../src/lib/safe-error";
import { changesHierarchy, linkDelta } from "../src/lib/world-delta";
import { textPrefixes } from "../src/lib/world-prefix";

function section(section: string, values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries({section,...values})) data.set(key, value);
  return parseSection(data);
}

test("Черновик принимает ровно допустимое число записей, превышение отклоняет", () => {
  for (const [key, limit] of [["attacks", MAX_ATTACKS], ["spells", MAX_SPELLS]] as const) {
    const list = Array.from({length:limit}, (_,i) => ({name:String(i)}));
    const valid = parseCharacterInput({name:"Герой",[key]:list});
    assert(valid.ok);
    assert.equal(valid.value[key].length,limit);
    assert.equal(parseCharacterInput({name:"Герой",[key]:[...list,{name:"Лишняя"}]}).ok,false);
  }
});

test("Описание заклинания проверяется одинаково в черновике и готовом листе", () => {
  const entry = {name:"Щит",level:"1",index:"0",manaCost:"0",description:"я".repeat(SPELL_DESCRIPTION_LIMIT)};
  const result = section("spells", entry);
  assert(result.entry?.list === "spells");
  assert.equal(result.entry.value?.description,entry.description);
  assert.equal(result.entry.value?.manaCost,0);
  entry.description += "я";
  assert.throws(() => section("spells",entry),Invalid);
  assert(!parseCharacterInput({name:"Герой",spells:[entry]}).ok);
  assert(!parseCharacterInput({name:"Герой",attacks:[{name:"Лук",notes:"я".repeat(301)}]}).ok);
});

test("Здоровье, мана и ручные значения не принимают выход за пределы", () => {
  const health = section("health",{hpMax:"20",hpCurrent:"0"});
  assert.equal(health.fields.concentration,"");
  assert.equal(section("health",{hpCurrent:"3",hpMax:"20"}).fields.deathFailures,0);
  assert.equal(section("bonus",{override:"−3"}).fields.spellAttackOverride,-3);
  assert.equal(section("dc",{override:""}).fields.spellDcOverride,null);
  assert.throws(()=>section("mana",{mana:"11",manaMax:"10"}),Invalid);
  assert.throws(()=>section("ability",{key:"xyz"}),Invalid);
  assert.throws(()=>section("unknown",{}),Invalid);
});

test("Парсер профиля не публикует скрытый лист, даже если пришла галочка", () => {
  const input = {name:"Клио",level:"9",publicName:"",publicBio:"",bio:"",race:"",charClass:"",age:"",
    subclass:"",background:"",alignment:"",experience:"0",appearance:"",backstory:"",shareSheet:"on"};
  assert.equal(section("profile",input).fields.shareSheet,false);
  assert.equal(section("profile",{...input,visible:"on"}).fields.shareSheet,true);
});

test("Сводка с главной не может подменить массив полного листа", () => {
  assert.throws(()=>applyChange({ac:15},{fields:{},entry:{list:"attacks",index:0,value:null}}));
  const keys = new Set<string>([...ownerKeys,...sharedKeys,...magicKeys]);
  for (const name of ["ownerId","campaignId","openFields","spellSlots","spellSlotsUsed"]) assert(!keys.has(name));
});

test("При изменении текста ссылки остаются на месте, дубликаты объединяются", () => {
  assert.deepEqual(linkDelta(["A","B"],["B","A","B"]),{add:[],remove:[]});
  assert.deepEqual(linkDelta(["A","B"],["B","C","C"]),{add:["C"],remove:["A"]});
  const old = {type:"RACE",parentId:null,raceId:null,visibility:"PUBLIC",title:"Эльфы",body:"X"};
  const edited = {...old,body:"Y"};
  assert(!changesHierarchy(old,edited));
  for (const field of ["title","parentId","raceId","visibility","type"])
    assert(changesHierarchy(old,{...old,[field]:"changed"}));
});

test("Предварительный отбор названий учитывает кириллицу, дефисы и границы слов", () => {
  const keys = textPrefixes("Полу-ЭЛЬФ и Ёжик [[замок|ref-0123456789ab]]Дрейк");
  for (const word of ["пол","эль","ёжи","дре"]) assert(keys.includes(word));
  assert(!keys.includes("олу"));
});

test("Сообщение ORM не попадает в ответ и журнал приложения", () => {
  const rows: unknown[][] = [];
  const original = console.error;
  try {
    console.error = (...args) => {rows.push(args)};
    const value = databaseFailure("note",new DrizzleQueryError("private_query",["private_input"],new Error("private_detail")));
    assert.doesNotMatch(JSON.stringify({value,rows}),/private_/);
    assert.equal(rows.length,1);
    const redirect = new Error("signal");
    assert.throws(() => databaseFailure("note",redirect),error => error === redirect);
  } finally { console.error = original; }
});

test("Снимок схемы включает RLS для всех таблиц Folio и версии заметок и предметов", () => {
  const read = (file:string) => readFileSync("drizzle/"+file,"utf8");
  const {tables} = JSON.parse(read("meta/0013_snapshot.json"));
  assert.equal(Object.keys(tables).length,20);
  for (const table of Object.keys(tables)) assert(tables[table].isRLSEnabled,table);
  for (const table of ["public.notes","public.items"]) assert.equal(tables[table].columns.revision.default,0);
  assert.doesNotMatch(read("0013_folio_251.sql"),/\b(drop|delete|truncate)\b/i);
});

test("Длинные тексты заметок и предметов не обрезаются сервером", () => {
  assert.equal(parseNoteInput({title:"План",body:"x".repeat(NOTE_BODY_LIMIT+1)}).ok,false);
  assert.equal(parseItemInput({name:"Щит",properties:"x".repeat(ITEM_LIMIT+1)}).ok,false);
});
