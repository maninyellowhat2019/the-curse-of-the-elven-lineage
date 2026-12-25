import type {Character} from "@/db/schema";
import type {AbilityKey,Attack,Spell} from "./dnd";

export type Editor =
 | {kind:"ac"|"speed"|"combat"|"health"|"mana"|"profile"|"features"|"equipment"|"notes"|"magic"|"dc"|"bonus"}
 | {kind:"ability";key:AbilityKey}
 | {kind:"spells"|"attacks";index:number};

export type Change = {
  fields: Partial<Character>;
  entry?: {index:number;list:"spells";value:Spell|null}|{index:number;list:"attacks";value:Attack|null};
};
export function applyChange<C extends Partial<Character>>(hero:C,change:Change):C{
  const result={...hero,...change.fields};
  const item=change.entry;
  if(item){
    const entries = hero[item.list];
    if (!entries || item.index < 0 || item.index > entries.length ||
        (item.value === null && item.index === entries.length)) throw new Error("Не удалось обновить список листа.");
    const rows=[...entries];
    if(item.value===null)rows.splice(item.index,1);
    else rows[item.index]=item.value;
    Object.assign(result,{[item.list]:rows});
  }
  return result;
}

// This is the complete allowlist for a group sheet. Never pass a database
// character to the group client, even when rendering the owner's preview.
export const sharedKeys=[
  "level","ac","speed","hpMax","hpCurrent","hpTemp","hitDice","hitDiceSpent","darkvision",
  "conditions","inspiration","exhaustion","deathSuccesses","deathFailures","counters",
  "abilities","saveProfs","skillProfs","attacks","features","traits","equipment","coins","usesMagic"
] as const;
export const magicKeys=["spellAbility","spellDcOverride","spellAttackOverride","spells","mana","manaMax","concentration"] as const;
export type Shared=Pick<Character,typeof sharedKeys[number]|typeof magicKeys[number]>;
export const ownerKeys = [
  "id", "revision", "draftStep", "name", "race", "charClass", "age", "publicName", "publicBio",
  "bio", "isHidden", "shareSheet", "subclass", "background", "alignment", "experience",
  "appearance", "backstory", "notes", "portraitUrl"
] as const;
export type OwnerSheet = Shared & Pick<Character, typeof ownerKeys[number]>;

export function pick<T,K extends keyof T>(source:T,keys:readonly K[]):Pick<T,K>{
  return Object.fromEntries(keys.map(k=>[k,source[k]])) as Pick<T,K>;
}

// Older JSON arrays can contain additional fields. Rebuild public entries
// instead of forwarding arbitrary keys, including private attack notes.
export function forGroup(c: Shared):Shared {
  const magic=c.usesMagic?pick(c,magicKeys):{
    spellAbility:"none" as const,spells:[],mana:0,manaMax:0,concentration:"",
    spellDcOverride:null,spellAttackOverride:null
  };
  return {
    ...pick(c,sharedKeys),...magic,
    attacks:c.attacks.map(({name,bonus,damage})=>({name,bonus,damage,notes:""})),
    counters:c.counters.map(({id,name,current,max,reset})=>({id,name,current,max,reset})),
    spells:magic.spells.map(({name,level,manaCost,school,castingTime,range,components,duration,description})=>
      ({name,level,manaCost,school,castingTime,range,components,duration,description})),
  };
}
