import {characters as c} from "@/db/schema";
import {and,eq} from "drizzle-orm";
import {getDb} from "@/db";
import type {PlayState} from "./character-play";
import type {AnyPgColumn} from "drizzle-orm/pg-core";

export const playColumns = {
  id:c.id, revision:c.revision, draftStep:c.draftStep, level:c.level, ac:c.ac, speed:c.speed,
  hpCurrent:c.hpCurrent, hpMax:c.hpMax, hpTemp:c.hpTemp, inspiration:c.inspiration,
  conditions:c.conditions, concentration:c.concentration, deathSuccesses:c.deathSuccesses,
  deathFailures:c.deathFailures, hitDiceSpent:c.hitDiceSpent, exhaustion:c.exhaustion,
  usesMagic:c.usesMagic, mana:c.mana, manaMax:c.manaMax, counters:c.counters,
} satisfies Record<keyof PlayState, AnyPgColumn>;

export function ownCharacter(campaign:string,user:string,id:string) {
  return and(eq(c.id,id),eq(c.campaignId,campaign),eq(c.ownerId,user));
}
export async function playState(campaign:string,user:string,id:string){
  const [row]=await getDb().select(playColumns).from(c).where(ownCharacter(campaign,user,id));
  return row;
}
