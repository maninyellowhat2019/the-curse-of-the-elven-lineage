// Node >= 22.13: node --test scripts/test-v2.mjs
import assert from "node:assert/strict";
import {test,after} from "node:test";
import {readFile,writeFile,mkdtemp,rm} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const tmp=await mkdtemp(join(tmpdir(),"folio-v2-"));
after(()=>rm(tmp,{force:true,recursive:true}));
for(const name of ["dnd","resources","item-input","character-input","character-play","note-text","world-text"]){
 const source=await readFile(new URL(`../src/lib/${name}.ts`,import.meta.url),"utf8");
 await writeFile(join(tmp,name+".mjs"),stripTypeScriptTypes(source).replace(/from "\.\/(dnd|resources)"/g,'from "./$1.mjs"'));
}
const load=name=>import(pathToFileURL(join(tmp,name+".mjs")).href);
const {playPatch}=await load("character-play");
const {emptyCharacterInput}=await load("character-input");
const {emptyItemInput,parseItemInput}=await load("item-input");
const {noteLines,noteInline,toggleNoteTask}=await load("note-text");
const {tokenizeExplicitWorldText,prepareExplicitReferences,worldPlainText}=await load("world-text");
const c={usesMagic:true,mana:1,manaMax:2,counters:[],hpCurrent:10,hpMax:20,hpTemp:3,spellSlots:{"1":2},spellSlotsUsed:{"1":1},conditions:[],concentration:"Свет",inspiration:false,deathSuccesses:0,deathFailures:0,hitDiceSpent:1,level:3,exhaustion:2};
const uuid="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const marker="[[старый народ|ref-123456abcdef]]";
test("NPC and PC start as private drafts",()=>{assert.equal(emptyCharacterInput("NPC").isHidden,true);assert.equal(emptyCharacterInput("PC").isHidden,true)});
test("damage first consumes temporary HP",()=>{assert.deepEqual(playPatch(c,{op:"damage",amount:"5"}).patch,{hpTemp:0,hpCurrent:8})});
test("damage cannot make HP negative; concentration ends at zero",()=>{assert.deepEqual(playPatch(c,{op:"damage",amount:"99"}).patch,{hpTemp:0,hpCurrent:0,concentration:""})});
test("healing caps at max and resets death saves",()=>{assert.deepEqual(playPatch(c,{op:"heal",amount:"999"}).patch,{hpCurrent:20,deathSuccesses:0,deathFailures:0})});
test("reject malformed or negative game actions",()=>{for(const amount of ["-1","1.5","x","99999","0"])assert.equal(playPatch(c,{op:"damage",amount}).ok,false);assert.equal(playPatch(c,{op:"fake"}).ok,false)});
test("mana is bounded and legacy slot commands cannot mutate a character",()=>{
 assert.deepEqual(playPatch(c,{op:"spend-mana",amount:"1"}).patch,{mana:0});
 assert.deepEqual(playPatch(c,{op:"restore-mana",amount:"1"}).patch,{mana:2});
 assert.equal(playPatch(c,{op:"restore-mana",amount:"2"}).ok,false);
 assert.equal(playPatch(c,{op:"spend-slot",slot:"1"}).ok,false);
 assert.equal(playPatch(c,{op:"restore-slot",slot:"1"}).ok,false);
});
test("short rest validates available dice; long rest restores basic resources",()=>{assert.equal(playPatch(c,{op:"short-rest",dice:"3",healing:"10"}).ok,false);assert.deepEqual(playPatch(c,{op:"short-rest",dice:"2",healing:"5"}).patch,{hitDiceSpent:3,hpCurrent:15,counters:[]});assert.deepEqual(playPatch(c,{op:"long-rest"}).patch,{hpCurrent:20,hpTemp:0,hitDiceSpent:0,counters:[],exhaustion:1,deathSuccesses:0,deathFailures:0});assert.equal(playPatch({...c,hpCurrent:0},{op:"long-rest"}).ok,false)});
test("death saves only at zero, no fourth success",()=>{assert.equal(playPatch(c,{op:"death-success"}).ok,false);assert.deepEqual(playPatch({...c,hpCurrent:0},{op:"death-success"}).patch,{deathSuccesses:1});assert.equal(playPatch({...c,hpCurrent:0,deathSuccesses:3},{op:"death-failure"}).ok,false)});
test("owner validation never silently drops malformed IDs",()=>{const v={...emptyItemInput(),name:"Талисман"};assert.equal(parseItemInput({...v,ownerCharacterId:"wrong"}).ok,false);assert.equal(parseItemInput({...v,ownerCharacterId:23}).ok,false);assert.equal(parseItemInput({...v,ownerCharacterId:uuid}).value.ownerCharacterId,uuid);assert.equal(parseItemInput(v).value.ownerCharacterId,"")});
test("notes support safe markup without interpreting HTML",()=>{assert.equal(noteLines("## Заголовок\n- [ ] Пункт\n- [x] Готово")[2].checked,true);assert.deepEqual(noteInline("<script>**А**</script>").map(x=>x.text),["<script>","А","</script>"]);assert.equal(toggleNoteTask("- [ ] Пункт",0),"- [x] Пункт");assert.equal(toggleNoteTask("Текст",0),null)});
test("explicit link follows ID after rename and preserves arbitrary label",()=>{assert.deepEqual(tokenizeExplicitWorldText(marker,[{id:uuid,title:"Новое название"}],other,{"123456abcdef":uuid}),[{text:"старый народ",targetId:uuid}]);assert.equal(worldPlainText(marker),"старый народ")});
test("hidden/deleted target renders only label, even if name matches another title",()=>{assert.deepEqual(tokenizeExplicitWorldText(marker,[{id:other,title:"старый народ"}],"self",{"123456abcdef":uuid}),[{text:"старый народ",targetId:undefined}])});
test("hidden bindings survive ordinary edits without exposing target ID",()=>{const result=prepareExplicitReferences("Привет "+marker,{},{"123456abcdef":uuid});assert.deepEqual(result,{links:{"123456abcdef":uuid},newTargets:[]});assert.deepEqual(prepareExplicitReferences("Текст",{},{"123456abcdef":uuid}),{links:{},newTargets:[]})});
test("explicit target validation rejects fake values and checks changed IDs",()=>{assert.equal(prepareExplicitReferences(marker,{"123456abcdef":"bad"},{}),null);assert.deepEqual(prepareExplicitReferences(marker,{"123456abcdef":other},{"123456abcdef":uuid}).newTargets,[other]);assert.equal(prepareExplicitReferences(marker.repeat(61),{},{}),null)});
