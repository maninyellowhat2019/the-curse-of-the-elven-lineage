import test from "node:test";
import assert from "node:assert/strict";
import {parseCharacterInput,emptyCharacterInput} from "../src/lib/character-input";
import {applyChange,forGroup,type Shared} from "../src/lib/sheet";
import {spellAttackBonus,spellSaveDc,DEFAULT_ABILITIES} from "../src/lib/dnd";

const hero={...emptyCharacterInput(),name:"Тест",isHidden:false};
test("Публичная карточка не открывает лист автоматически",()=>{
  for(const [isHidden,shareSheet,expected] of [[false,undefined,false],[true,true,false],[false,true,true]]){
    const res=parseCharacterInput({...hero,isHidden,shareSheet});
    assert(res.ok);assert.equal(res.value.shareSheet,expected);
  }
});
test("Старое заклинание без цены отличается от бесплатного",()=>{
  const res=parseCharacterInput({...hero,usesMagic:true,spells:[{name:"A"},{name:"B",manaCost:0},{name:"C",manaCost:7}]});
  assert(res.ok);assert.deepEqual(res.value.spells.map(v=>v.manaCost),[null,0,7]);
  for(const manaCost of [-1,0.5,10000,"5"])assert(!parseCharacterInput({...hero,spells:[{manaCost}]}).ok);
});
test("Нулевые и отрицательные значения сохраняются независимо от спасброска",()=>{
  for(const bonus of [null,0,-2,7]){
    const res=parseCharacterInput({...hero,usesMagic:true,spellAttackOverride:bonus,spellDcOverride:0});
    assert(res.ok);assert.equal(res.value.spellAttackOverride,bonus);assert.equal(res.value.spellDcOverride,0);
  }
  assert.equal(spellSaveDc("int",DEFAULT_ABILITIES,4),12);
  assert.equal(spellAttackBonus("int",DEFAULT_ABILITIES,4),4);
  assert(!parseCharacterInput({...hero,spellAttackOverride:2.5}).ok);
  assert(!parseCharacterInput({...hero,spellDcOverride:-2}).ok);
});
test("Публичная проекция не содержит личных записей, исходного имени и отключённой магии",()=>{
  const source={...hero,deathSuccesses:0,deathFailures:0,concentration:"Туман",hitDiceSpent:0,counters:[],
    notes:"Секрет",bio:"Секрет",backstory:"Секрет",portraitUrl:"Секрет",mana:77,manaMax:99,
    attacks:[{name:"Лук",bonus:"+4",damage:"1к6",notes:"Секрет"}],spells:[{name:"Туман",level:1,school:"",
      description:"",range:"",components:"",duration:"",castingTime:"",secret:"Секрет"}]};
  for(const usesMagic of [true,false]){
    const result=forGroup({...source,usesMagic});
    assert.doesNotMatch(JSON.stringify(result),/Секрет|Тест/);
    assert.equal(result.spells.length,usesMagic?1:0);
    assert.equal(result.mana,usesMagic?77:0);assert.equal(result.concentration,usesMagic?"Туман":"");
    assert.equal(result.attacks[0].name,"Лук");
  }
});
test("Сохранение и удаление строки используют исходный индекс массива",()=>{
  const spells:Shared["spells"]=[3,0,2].map(level=>({name:"Тест",level,school:"",description:"",range:"",components:"",duration:"",castingTime:""}));
  const result=applyChange({spells,ac:18},{fields:{revision:2},entry:{list:"spells",index:1,value:{...spells[1],manaCost:0}}});
  assert.equal(result.ac,18);assert.equal(result.spells[1].manaCost,0);
  assert.equal(spells[1].manaCost,undefined);
  assert.deepEqual(applyChange(result,{fields:{},entry:{list:"spells",index:1,value:null}}).spells.map(v=>v.level),[3,2]);
});
