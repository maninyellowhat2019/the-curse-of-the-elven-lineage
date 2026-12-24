import {test} from "node:test";
import {PgDialect} from "drizzle-orm/pg-core";
import {cardColumns,portraitVisible} from "../src/lib/card";
import assert from "node:assert/strict";
import {playPatch,type PlayState} from "../src/lib/character-play";
import {parseCharacterInput,emptyCharacterInput} from "../src/lib/character-input";
import {proficiencyBonus} from "../src/lib/dnd";
import {returnPath} from "../src/lib/request-route";
import {canCreateKind,canSeePrivateSheet} from "../src/lib/characters";

const base:PlayState={
  id:"pc",revision:1,level:3,ac:15,speed:30,draftStep:0,
  hpCurrent:16,hpTemp:2,hpMax:20,usesMagic:true,mana:12,manaMax:18,exhaustion:0,
  inspiration:false,conditions:[],concentration:"Метка",deathFailures:0,deathSuccesses:0,
  hitDiceSpent:0,counters:[],
};
function act(c:PlayState,op:string,fields:Record<string,string>={}){
  const res=playPatch(c,{op,...fields},()=>"id1");
  if(!res.ok)throw Error(res.error);
  return {...c,...res.patch};
}
test("4 → 5 уровень, вдохновение",()=>{
  assert.equal(proficiencyBonus(4),2);
  assert.equal(proficiencyBonus(5),3);
  assert.equal(act(base,"inspiration").inspiration,true);
});
test("урон, временные хиты, потеря концентрации и лечение",()=>{
  const hit=act(base,"damage",{amount:"4"});
  assert.deepEqual([hit.hpCurrent,hit.hpTemp],[14,0]);
  const fallen=act(hit,"damage",{amount:"50"});
  assert.equal(fallen.concentration,"");
  const saved=act(fallen,"death-success");
  assert.equal(saved.deathSuccesses,1);
  const healed=act(saved,"heal",{amount:"40"});
  assert.equal(healed.deathSuccesses,0);
  assert.equal(healed.hpCurrent,20);
});
test("черновик, неизвестный предел и запрет прежних ячеек",()=>{
  assert.throws(()=>act({...base,draftStep:2},"damage",{amount:"2"}));
  assert.throws(()=>act({...base,hpMax:0,hpCurrent:0},"death-success"));
  assert.throws(()=>act(base,"spend-slot",{slot:"1"}));
});
test("мана только у героев с магией, отдых не меняет остаток",()=>{
  const mage=act(base,"spend-mana",{amount:"3"});
  assert.equal(mage.mana,9);
  assert.equal(act(mage,"long-rest").mana,9);
  assert.equal(act(mage,"restore-mana",{amount:"9"}).mana,18);
  assert.equal(act(mage,"spend-mana",{amount:"9"}).usesMagic,true);
  for(const amount of ["-1","0","9999","2.1","1x"])assert.throws(()=>act(base,"spend-mana",{amount}));
  assert.throws(()=>act({...base,usesMagic:false},"spend-mana",{amount:"1"}));
  assert.throws(()=>act({...base,usesMagic:false},"concentration",{concentration:"Нельзя"}));
});
test("счётчики ограничены одним листом, переименование и удаление",()=>{
  const f={name:"Зелья",max:"3",current:"2",reset:"any"};
  const hero=act(base,"counter-save",f);
  assert.equal(base.counters.length,0);
  assert.throws(()=>act(hero,"counter-change",{counter:"foreign",current:"1"}));
  assert.throws(()=>act(hero,"counter-change",{counter:"id1",current:"4"}));
  assert.throws(()=>act(hero,"counter-save",{...f,max:""}));
  const edited=act(hero,"counter-save",{...f,name:"Связки",counter:"id1"});
  assert.equal(edited.counters[0].name,"Связки");
  assert.equal(act(edited,"counter-remove",{counter:"id1"}).counters.length,0);
});
test("отдых меняет только выбранные ресурсы",()=>{
  const hero={...base,counters:(["short","long","any","manual"] as const).map(reset=>({reset,name:reset,id:reset,max:5,current:1}))};
  assert.deepEqual(act(hero,"short-rest",{dice:"0",healing:"0"}).counters.map(c=>c.current),[5,1,5,1]);
  assert.deepEqual(act(hero,"long-rest").counters.map(c=>c.current),[1,5,5,1]);
});
test("счётчики остаются на своих местах при правках, новые добавляются в конец",()=>{
  const counters=["c","a","b"].map(id=>({id,name:id,current:1,max:4,reset:"short" as const}));
  const hero={...base,counters};
  const form={name:"Стрелы",current:"3",max:"4",reset:"long"};
  const edited=act(hero,"counter-save",{...form,counter:"b",position:"1"});
  assert.deepEqual(edited.counters,[counters[0],counters[1],{id:"b",name:"Стрелы",current:3,max:4,reset:"long"}]);
  const added=act(edited,"counter-save",{...form,name:"Зелья"});
  assert.deepEqual(added.counters.map(v=>v.id),["c","a","b","id1"]);
  const changed=act(added,"counter-change",{counter:"b",current:"2"});
  const removed=act(changed,"counter-remove",{counter:"a"});
  assert.deepEqual(removed.counters.map(v=>v.id),["c","b","id1"]);
  assert.equal(removed.counters[1].current,2);
});
test("старые команды перестановки счётчиков отклоняются",()=>{
  const counters=["a","b","c"].map(id=>({id,name:id,current:1,max:4,reset:"manual" as const}));
  for (const op of ["counter-up","counter-down"]) {
    assert.equal(playPatch({...base,counters},{op,counter:"b"}).ok,false);
  }
  assert.deepEqual(counters.map(v=>v.id),["a","b","c"]);
});
test("скрытые по умолчанию, секретные поля нельзя отметить открытыми",()=>{
  const raw={...emptyCharacterInput(),name:"Торвин",bio:"Тайна",openFields:["race","bio","hpCurrent","notes"]};
  const res=parseCharacterInput(raw);
  assert(res.ok);
  assert.equal("openFields" in res.value,false);
  assert.equal(res.value.publicBio,"");
  assert.equal(res.value.isHidden,true);
  assert.equal(res.value.usesMagic,false);
  assert.equal(parseCharacterInput({...raw,hpCurrent:7,hpMax:2}).ok,false);
  assert.equal(parseCharacterInput({...raw,mana:7,manaMax:2}).ok,false);
});
test("роль мастера не даёт прав на чужой лист",()=>{
  assert.equal(canSeePrivateSheet({userId:"другой",role:"DM"},{ownerId:"игрок"}),false);
});
test("только мастер создаёт NPC, личного героя может создать каждый",()=>{
  assert.equal(canCreateKind("PLAYER","NPC"),false);
  assert.equal(canCreateKind("DM","NPC"),true);
  assert.equal(canCreateKind("PLAYER","PC"),true);
  assert.equal(canCreateKind("DM","PC"),true);
});
test("возврат к запросу использует только допустимые адреса",()=>{
  assert.equal(returnPath("mine","2","a"),"/calendar/requests?view=mine&page=2");
  assert.equal(returnPath("meeting","1","a"),"/calendar/a");
  assert.equal(returnPath("//example.invalid","abc","a"),"/calendar/requests?view=inbox&page=1");
});
test("публикация не меняет основного героя и не принимает старую маску полей",()=>{
  const parsed=parseCharacterInput({...emptyCharacterInput(),name:"Торвин",publicName:"Странник",
    publicBio:"Вестник",isHidden:false,openFields:["items","age","notes"],isActive:true,activate:"yes"});
  assert(parsed.ok);
  assert.equal(parsed.value.isHidden,false);
  assert.equal(parsed.value.publicName,"Странник");
  assert.equal(parsed.value.publicBio,"Вестник");
  for (const key of ["isActive","activate","openFields"]) assert.equal(key in parsed.value,false);
});
test("открытая карточка содержит базовые сведения, а проверка портрета учитывает владельца, видимость и черновик",()=>{
  assert.deepEqual(Object.keys(cardColumns).sort(),
    ["id","kind","name","publicBio","race","charClass","level","portrait","updatedAt"].sort());
  const pg=new PgDialect();
  const access=pg.sqlToQuery(portraitVisible("user")!);
  assert.match(access.sql,/owner_id/);
  assert.match(access.sql,/is_hidden/);
  assert.match(access.sql,/draft_step/);
  assert.deepEqual(access.params,["user",false,0]);
  assert.doesNotMatch(access.sql+pg.sqlToQuery(cardColumns.portrait).sql,/open_fields/);
});
