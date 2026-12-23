import test from "node:test";
import assert from "node:assert/strict";
import { buildWorldTree, worldRaceScope, type WorldTreeRow } from "../src/lib/world";
import { tokenizeExplicitWorldText } from "../src/lib/world-text";

const row=(id:string,parentId:string|null,type:WorldTreeRow["type"]="LOCATION",raceId:string|null=null)=>
  ({id,title:id,parentId,type,raceId});

test("cycle members are roots, ordinary descendants remain attached",()=>{
 const tree=buildWorldTree([row("c","b"),row("b","a"),row("a","b"),row("d","d"),row("e","missing")]);
 assert.deepEqual(tree.map(v=>v.id),["a","b","d","e"]);
 assert.equal(tree[1].children[0].id,"c");
});
test("deep tree has no recursive sort, disconnected race links do not include descendants",()=>{
 const deep=Array.from({length:12000},(_,i)=>row(String(i),i?String(i-1):null,i?"LOCATION":"RACE"));
 const tree=buildWorldTree(deep);
 assert.equal(tree.length,1);
 let n=1, node=tree[0];
 while (node.children.length) {node=node.children[0]; n++;}
 assert.equal(n,deep.length);
 const scope=worldRaceScope([...deep,row("x",null,"LOCATION","0"),row("y","x"),row("z","hidden")],"0");
 assert.equal(scope.articleIds.length,deep.length+1);
 assert.equal(scope.articleIds.at(-1),"x");
 assert.equal(worldRaceScope(deep,"hidden").articleIds.length,0);
});
test("longest visible title wins, duplicates and hidden explicit targets stay plain",()=>{
 const titles=["Город","Город Солнца","Луна","луна","Город (Ночь)"].map((title,i)=>({title,id:String(i)}));
 const text="🌒 ГОРОД СОЛНЦА, городки, Город (Ночь) и Луна. [[Город|ref-123456abcdef]]";
 const parts=tokenizeExplicitWorldText(text,titles,"self",{"123456abcdef":"hidden"});
 assert.equal(parts.map(p=>p.text).join(""),text.split("[[")[0]+"Город");
 assert.deepEqual(parts.flatMap(p=>p.targetId?[p.targetId]:[]),["1","4"]);
});
