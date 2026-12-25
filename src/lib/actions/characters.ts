"use server";

import { databaseFailure } from "@/lib/safe-error";

import { storeImage } from "@/lib/media-storage.mjs";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { canCreateKind } from "@/lib/characters";
import { MAX_PC_PER_PLAYER, parseCharacterInput } from "@/lib/character-input";
import { playColumns,playState,ownCharacter } from "@/lib/play-read";
import { playPatch, type PlayState } from "@/lib/character-play";
import { isWorldId } from "@/lib/world-meta";
import { requireSession } from "@/lib/auth";

export type CharacterActionState = { error?: string; conflict?: boolean };
function nextStep(data:FormData) {
  const step = data.get("step")??(data.get("exit")==="1"?data.get("fallbackStep"):null);
  return typeof step==="string" && /^[1-4]$/.test(step) ? Number(step) : 0;
}
function afterSave(id:string,step:number,data:FormData) : never {
  revalidatePath("/");
  revalidatePath("/heroes");
  revalidatePath("/characters");
  revalidatePath(`/characters/${id}`);
  revalidatePath(`/game/${id}`);
  if(data.get("exit")==="1") redirect("/heroes");
  if(step) redirect(`/characters/${id}/edit?saved=${step}`);
  redirect(`/game/${id}`);
}

function readPayload(formData: FormData): unknown {
  const raw = formData.get("payload");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function createCharacterAction(
  _prev: CharacterActionState,
  formData: FormData,
): Promise<CharacterActionState> {
  try {
    const session = await requireSession();

    if (!session.campaign) {
      return { error: "Кампания не найдена." };
    }

    const parsed = parseCharacterInput(readPayload(formData));

    if (!parsed.ok) {
      return { error: parsed.error };
    }

    const input = parsed.value;
    const draftStep=nextStep(formData)||1;

    if (!canCreateKind(session.role, input.kind)) {
      return { error: "Только мастер может создавать NPC." };
    }

    if (input.portraitUrl && input.kind === "PC") {
      const [{total}] = await getDb().select({total:count()}).from(characters).where(and(
        eq(characters.ownerId,session.user.id),eq(characters.campaignId,session.campaign.id),eq(characters.kind,"PC")));
      if (total >= MAX_PC_PER_PLAYER) return {error:"Лимит героев достигнут. Проверьте черновики."};
    }
    try {input.portraitUrl=await storeImage(input.portraitUrl,session.campaign.id);} catch {return {error:"Не удалось сохранить портрет. Повторите попытку."};}
    const db = getDb();

    const created = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.user.id}))`);
      if (input.kind === "PC") {
        const [{value}] = await tx.select({value:count()}).from(characters).where(and(eq(characters.ownerId,session.user.id),eq(characters.campaignId,session.campaign!.id),eq(characters.kind,"PC")));
        if (value >= MAX_PC_PER_PLAYER) return null;
      }
      const [row] = await tx.insert(characters).values({
        campaignId: session.campaign!.id, ownerId: session.user.id, ...input, isHidden:true, shareSheet:false, draftStep,
      }).returning({id:characters.id});
      return row;
    });
    if (!created) return {error:`В этой кампании у вас уже ${MAX_PC_PER_PLAYER} личных героев с учётом черновиков.`};
    afterSave(created.id,draftStep,formData);
  } catch (error) {
    return databaseFailure("createCharacterAction", error);
  }
}

export async function updateCharacterAction(
  _prev: CharacterActionState,
  formData: FormData,
): Promise<CharacterActionState> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    const raw=readPayload(formData);
    const parsed = parseCharacterInput(raw);

    if (!parsed.ok) {
      return { error: parsed.error };
    }

    if (!isWorldId(id)) return {error:"Персонаж не найден."};
    const db = getDb();
    if(!session.campaign)return {error:"Персонаж не найден."};
    const [existing] = await db.select({id:characters.id,revision:characters.revision,kind:characters.kind,
      campaignId:characters.campaignId, ownerId:characters.ownerId,hitDiceSpent:characters.hitDiceSpent,
      hpCurrent:characters.hpCurrent,hpMax:characters.hpMax,usesMagic:characters.usesMagic,mana:characters.mana,
      manaMax:characters.manaMax,draftStep:characters.draftStep}).from(characters)
      .where(ownCharacter(session.campaign.id,session.user.id,id)).limit(1);

    if (!existing || !session.campaign || existing.campaignId !== session.campaign.id) {
      return { error: "Персонаж не найден." };
    }

    if (existing.ownerId!==session.user.id) {
      return { error: "Нет прав на редактирование этого персонажа." };
    }

    if(!existing.draftStep)return {error:"Откройте игровой лист для редактирования."};
    if (String(existing.revision) !== formData.get("revision")) {
      const current="Хиты "+existing.hpCurrent+"/"+existing.hpMax+(existing.usesMagic?", мана "+existing.mana+"/"+existing.manaMax:"");
      return {conflict:true,error:"Персонаж уже изменён. "+current+". Скопируйте правки и обновите страницу."};
    }
    const keepPortrait=(raw as {preservePortrait?:unknown})?.preservePortrait===true&&!parsed.value.portraitUrl;
    if(!keepPortrait){try{parsed.value.portraitUrl=await storeImage(parsed.value.portraitUrl,session.campaign.id);}catch{return {error:"Не удалось сохранить портрет. Повторите попытку."};}}
    const draftStep=existing.draftStep ? nextStep(formData) : 0;
    if(existing.draftStep>0&&!draftStep&&existing.draftStep!==4)
      return {error:"Перед завершением проверьте доступ на последнем шаге."};
    const input=parsed.value;
    const saved=await db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.user.id}))`);
      const scope=ownCharacter(existing.campaignId,session.user.id,id);
      const [row]=await tx.update(characters).set({
        ...input, kind:existing.kind, draftStep, isHidden:!!draftStep||input.isHidden, shareSheet:!draftStep&&input.shareSheet,
        portraitUrl:keepPortrait?undefined:input.portraitUrl,
        spellSlots:undefined, spellSlotsUsed:undefined,
        ...(input.usesMagic ? {} : {mana:undefined,manaMax:undefined,spells:undefined,spellAbility:undefined}),
        ...(input.hpCurrent>0 ? {deathSuccesses:0,deathFailures:0}:{}),
        hitDiceSpent: Math.min(existing.hitDiceSpent,input.level),
        revision:existing.revision+1, updatedAt:new Date(),
      }).where(and(scope,eq(characters.revision,existing.revision))).returning({id:characters.id});
      return row;
    });
    if(!saved) return {error:"Лист изменился на другом устройстве. Скопируйте правки перед обновлением.",conflict:true};
    afterSave(id,draftStep,formData);
  } catch (error) {
    return databaseFailure("updateCharacterAction", error);
  }
}

export async function deleteCharacterAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    if (!session.campaign||!isWorldId(id)) redirect("/heroes");
    const [deleted]=await getDb().delete(characters).where(and(ownCharacter(session.campaign.id,session.user.id,id),
      sql`${characters.revision}::text = ${String(formData.get("revision"))}`)).returning({id:characters.id});
    revalidatePath("/"); revalidatePath("/heroes"); revalidatePath("/characters");
    redirect(deleted?"/heroes":"/heroes?error=stale");
  } catch (error) {
    throw new Error(databaseFailure("deleteCharacterAction", error).error);
  }
}

export async function setActiveCharacterAction(id: string, selected: boolean): Promise<boolean> {
  try {
    const { user, campaign } = await requireSession();
    if (!campaign || !isWorldId(id) || typeof selected !== "boolean") return false;
    const ok = await getDb().transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
      const scope = and(eq(characters.campaignId, campaign.id), eq(characters.ownerId, user.id),
        eq(characters.kind, "PC"), eq(characters.draftStep, 0));
      const target = and(scope, eq(characters.id, id));
      // Keep the new choice alive until the old one has been cleared.
      const [row] = await tx.select({ active: characters.isActive }).from(characters).where(target).for("update");
      if (!row) return false;
      if (row.active === selected) return true;
      if (selected) {
        await tx.update(characters).set({ isActive: false }).where(and(scope, eq(characters.isActive, true)));
      }
      await tx.update(characters).set({ isActive: selected }).where(target);
      return true;
    });
    revalidatePath("/");
    revalidatePath("/heroes");
    return ok;
  } catch (error) {
    databaseFailure("setActiveCharacterAction", error);
    return false;
  }
}

// A resource mutation returns only the new play state. No dashboard refresh, image
// queries or complete sheets on each tap. The same guard protects every operation.
export async function playCharacterAction(formData:FormData):Promise<{state?:PlayState;error?:string;conflict?:boolean}> {
  try {
    const session=await requireSession(), id=formData.get("id");
    const denied={error:"Персонаж недоступен."};
    if(!session.campaign || !isWorldId(id)) return denied;
    const args=[session.campaign.id,session.user.id,id] as const;
    const c=await playState(...args);
    if(!c) return denied;
    const conflict={error:"Данные изменились на другом устройстве. Сверьте значения и повторите действие.",conflict:true};
    if(String(c.revision)!==formData.get("revision")) return {...conflict,state:c};
    const result=playPatch(c,Object.fromEntries(formData));
    if(!result.ok) return {error:result.error};
    const [state]=await getDb().update(characters)
      .set({...result.patch,revision:c.revision+1,updatedAt:new Date()})
      .where(and(ownCharacter(...args),eq(characters.revision,c.revision))).returning(playColumns);
    return state?{state}:{...conflict,state:await playState(...args)};
  } catch (error) {
    return databaseFailure("playCharacterAction", error);
  }
}
