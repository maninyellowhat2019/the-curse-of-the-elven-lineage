"use server";

import { databaseFailure } from "@/lib/safe-error";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { worldTags } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canManageWorldTags, isWorldId } from "@/lib/world";
import { WORLD_TAG_NAME_LIMIT } from "@/lib/world-input";

export type WorldTagActionState = { error?: string };

type WorldTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function lockWorld(tx: WorldTx, campaignId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${campaignId}, 0))`);
}

async function tagNameTaken(tx: WorldTx, campaignId: string, name: string, excludeId?: string): Promise<boolean> {
  const [row] = await tx.select({ id: worldTags.id }).from(worldTags).where(and(
    eq(worldTags.campaignId, campaignId), sql`lower(${worldTags.name}) = lower(${name})`, excludeId ? ne(worldTags.id, excludeId) : undefined,
  )).limit(1);
  return Boolean(row);
}

function readName(formData: FormData) {
  const raw = formData.get("name");
  return typeof raw === "string" && raw.trim().length <= WORLD_TAG_NAME_LIMIT ? raw.trim() : "";
}

function refreshTags(): never {
  revalidatePath("/world/tags");
  revalidatePath("/world");
  revalidatePath("/world/[id]", "page");
  revalidatePath("/world/[id]/edit", "page");
  revalidatePath("/world/new");
  redirect("/world/tags");
}

export async function createWorldTagAction(_prev: WorldTagActionState, formData: FormData): Promise<WorldTagActionState> {
  try {
    const session = await requireSession();
    if (!session.campaign || !canManageWorldTags({ userId: session.user.id, role: session.role })) return { error: "Управлять тегами может только мастер." };
    const campaignId = session.campaign.id;
    const name = readName(formData);
    if (!name) return { error: `Введите название тега (до ${WORLD_TAG_NAME_LIMIT} символов).` };
    const created = await getDb().transaction(async (tx) => {
      await lockWorld(tx, campaignId);
      if (await tagNameTaken(tx, campaignId, name)) return false;
      await tx.insert(worldTags).values({ campaignId, name });
      return true;
    });
    if (!created) return { error: "Такой тег уже есть." };
    refreshTags();
  } catch (error) {
    return databaseFailure("createWorldTagAction", error);
  }
}

export async function renameWorldTagAction(_prev: WorldTagActionState, formData: FormData): Promise<WorldTagActionState> {
  try {
    const session = await requireSession();
    if (!session.campaign || !canManageWorldTags({ userId: session.user.id, role: session.role })) return { error: "Управлять тегами может только мастер." };
    const campaignId = session.campaign.id;
    const id = formData.get("id");
    const name = readName(formData);
    if (!isWorldId(id) || !name) return { error: `Введите название тега (до ${WORLD_TAG_NAME_LIMIT} символов).` };
    const result = await getDb().transaction(async (tx) => {
      await lockWorld(tx, campaignId);
      if (await tagNameTaken(tx, campaignId, name, id)) return "duplicate";
      const [row] = await tx.update(worldTags).set({ name }).where(and(eq(worldTags.id, id), eq(worldTags.campaignId, campaignId))).returning({ id: worldTags.id });
      return row ? "updated" : "missing";
    });
    if (result === "duplicate") return { error: "Такой тег уже есть." };
    if (result === "missing") return { error: "Тег не найден." };
    refreshTags();
  } catch (error) {
    return databaseFailure("renameWorldTagAction", error);
  }
}

export async function deleteWorldTagAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = formData.get("id");
    if (!session.campaign || !isWorldId(id) || !canManageWorldTags({ userId: session.user.id, role: session.role })) redirect("/world");
    const campaignId = session.campaign.id;
    await getDb().transaction(async (tx) => {
      await lockWorld(tx, campaignId);
      await tx.delete(worldTags).where(and(eq(worldTags.id, id), eq(worldTags.campaignId, campaignId)));
    });
    refreshTags();
  } catch (error) {
    throw new Error(databaseFailure("deleteWorldTagAction", error).error);
  }
}
