"use server";

import { storeImage } from "@/lib/media-storage.mjs";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, sql, getTableColumns } from "drizzle-orm";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { canCreateKind, canEditCharacter } from "@/lib/characters";
import { MAX_PC_PER_PLAYER, parseCharacterInput } from "@/lib/character-input";
import { playPatch } from "@/lib/character-play";
import { isWorldId } from "@/lib/world-meta";
import { requireSession } from "@/lib/auth";

export type CharacterActionState = { error?: string };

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
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseCharacterInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const input = parsed.value;

  if (!canCreateKind(session.role, input.kind)) {
    return { error: "Только мастер может создавать NPC." };
  }

  try {input.portraitUrl=await storeImage(input.portraitUrl,session.campaign.id);} catch {return {error:"Не удалось сохранить портрет. Повторите попытку."};}
  const db = getDb();

  const created = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.user.id}))`);
    if (input.kind === "PC") {
      const [{value}] = await tx.select({value:count()}).from(characters).where(and(eq(characters.ownerId,session.user.id),eq(characters.kind,"PC")));
      if (value >= MAX_PC_PER_PLAYER) return null;
    }
    const [row] = await tx.insert(characters).values({
      campaignId: session.campaign!.id, ownerId: session.user.id, ...input,
    }).returning({id:characters.id});
    return row;
  });
  if (!created) return {error:"Можно создать не больше 5 личных персонажей."};
  revalidatePath("/");
  revalidatePath("/characters");
  redirect(`/characters/${created.id}`);
}

export async function updateCharacterAction(
  _prev: CharacterActionState,
  formData: FormData,
): Promise<CharacterActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const raw=readPayload(formData);
  const parsed = parseCharacterInput(raw);

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  if (!isWorldId(id)) return {error:"Персонаж не найден."};
  const db = getDb();
  const [existing] = await db.select({...getTableColumns(characters),portraitUrl:sql<string>`''`}).from(characters).where(eq(characters.id, id)).limit(1);

  if (!existing || !session.campaign || existing.campaignId !== session.campaign.id) {
    return { error: "Персонаж не найден." };
  }

  if (!canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    return { error: "Нет прав на редактирование этого персонажа." };
  }

  if (String(existing.revision) !== formData.get("revision")) return {error:"Персонаж уже изменён. Скопируйте правки и обновите страницу."};
  const keepPortrait=(raw as {preservePortrait?:unknown})?.preservePortrait===true&&!parsed.value.portraitUrl;
  if(!keepPortrait){try{parsed.value.portraitUrl=await storeImage(parsed.value.portraitUrl,session.campaign.id);}catch{return {error:"Не удалось сохранить портрет. Повторите попытку."};}}
  const slots = Object.fromEntries(Object.entries(existing.spellSlotsUsed).map(([k,v])=>[k,Math.min(v,parsed.value.spellSlots[k] ?? 0)]));
  const [saved] = await db
    .update(characters)
    .set({
      ...parsed.value,
      portraitUrl:keepPortrait?undefined:parsed.value.portraitUrl,
      spellSlotsUsed: slots,
      hitDiceSpent: Math.min(existing.hitDiceSpent,parsed.value.level),
      revision: sql`${characters.revision}+1`,
      // Тип персонажа не меняется после создания.
      kind: existing.kind,
      updatedAt: new Date(),
    })
    .where(and(eq(characters.id, id),eq(characters.revision,existing.revision),eq(characters.ownerId,session.user.id))).returning({id:characters.id});
  if (!saved) return {error:"Персонаж уже изменён. Обновите страницу."};
  revalidatePath("/");
  revalidatePath("/characters");
  revalidatePath(`/characters/${id}`);
  redirect(`/characters/${id}`);
}

export async function deleteCharacterAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  if (!isWorldId(id)) redirect("/characters");
  const backToNpc = formData.get("tab") === "npc";
  const db = getDb();
  const [existing] = await db.select({...getTableColumns(characters),portraitUrl:sql<string>`''`}).from(characters).where(eq(characters.id, id)).limit(1);

  if (existing && session.campaign && existing.campaignId === session.campaign.id && canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    await db.delete(characters).where(eq(characters.id, id));
    revalidatePath("/");
    revalidatePath("/characters");
    redirect(backToNpc ? "/characters?tab=npc" : "/characters");
  }

  redirect(`/characters/${id}`);
}

/** Быстрое скрытие/показ карточки из списка. Доступно только владельцу. */
export async function toggleCharacterHiddenAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const hidden = formData.get("hidden") === "true";

  if (!session.campaign || !isWorldId(id)) {
    return;
  }

  const db = getDb();
  const [existing] = await db.select({...getTableColumns(characters),portraitUrl:sql<string>`''`}).from(characters).where(eq(characters.id, id)).limit(1);

  if (!existing || existing.campaignId !== session.campaign.id) {
    return;
  }

  if (!canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    return;
  }

  await db
    .update(characters)
    .set({ isHidden: hidden, revision: sql`${characters.revision}+1`, updatedAt: new Date() })
    .where(eq(characters.id, id));

  revalidatePath("/");
  revalidatePath("/characters");
  revalidatePath(`/characters/${id}`);
}

export async function setActiveCharacterAction(formData: FormData) {
  const session = await requireSession();
  const id = formData.get("id");
  if (!session.campaign || !isWorldId(id)) return;
  await getDb().transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.user.id}))`);
    const scope = and(eq(characters.campaignId,session.campaign!.id),eq(characters.ownerId,session.user.id),eq(characters.kind,"PC"));
    const [target] = await tx.select({id:characters.id,isActive:characters.isActive}).from(characters).where(and(scope,eq(characters.id,id)));
    if (!target) return;
    await tx.update(characters).set({isActive:false}).where(scope);
    if (!target.isActive) await tx.update(characters).set({isActive:true}).where(and(scope,eq(characters.id,id)));
  });
  revalidatePath("/"); revalidatePath("/characters"); revalidatePath(`/characters/${id}`);
}
export async function duplicateCharacterAction(formData:FormData) {
  const session=await requireSession(), id=formData.get("id");
  if (!session.campaign || !isWorldId(id)) return;
  const created=await getDb().transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${session.user.id}))`);
    const [c]=await tx.select().from(characters).where(and(eq(characters.id,id),eq(characters.ownerId,session.user.id),eq(characters.campaignId,session.campaign!.id)));
    if (!c || !canCreateKind(session.role,c.kind)) return null;
    if(c.kind==="PC") {
      const [{value}]=await tx.select({value:count()}).from(characters).where(and(eq(characters.ownerId,session.user.id),eq(characters.kind,"PC")));
      if(value>=MAX_PC_PER_PLAYER) return null;
    }
    const {id:_id,createdAt,updatedAt,...data}=c;
    const [copy]=await tx.insert(characters).values({...data,name:c.name.slice(0,71)+" (копия)",isActive:false,isHidden:true,revision:0}).returning({id:characters.id});
    return copy;
  });
  if(!created) redirect(`/characters/${id}?error=duplicate`);
  revalidatePath("/characters"); redirect(`/characters/${created.id}/edit`);
}
export async function playCharacterAction(_prev:CharacterActionState, formData:FormData):Promise<CharacterActionState> {
  const session=await requireSession(), id=formData.get("id");
  if(!session.campaign || !isWorldId(id)) return {error:"Персонаж недоступен."};
  const condition=and(eq(characters.id,id),eq(characters.campaignId,session.campaign.id),eq(characters.ownerId,session.user.id));
  const [c]=await getDb().select({...getTableColumns(characters),portraitUrl:sql<string>`''`}).from(characters).where(condition);
  if(!c) return {error:"Персонаж недоступен."};
  if(String(c.revision)!==formData.get("revision")) return {error:"Персонаж изменился. Обновите страницу."};
  const result=playPatch(c,Object.fromEntries(formData));
  if(!result.ok) return {error:result.error};
  const [saved]=await getDb().update(characters).set({...result.patch,revision:sql`${characters.revision}+1`,updatedAt:new Date()}).where(and(condition,eq(characters.revision,c.revision))).returning({id:characters.id});
  if(!saved) return {error:"Персонаж изменился. Обновите страницу."};
  revalidatePath("/"); revalidatePath(`/characters/${id}`); return {};
}
