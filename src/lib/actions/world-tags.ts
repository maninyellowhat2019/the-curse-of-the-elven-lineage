"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { worldTags } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canManageWorldTags } from "@/lib/world";
import { WORLD_TAG_NAME_LIMIT } from "@/lib/world-input";

export type WorldTagActionState = { error?: string };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}

async function tagNameTaken(
  campaignId: string,
  name: string,
  excludeId?: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: worldTags.id })
    .from(worldTags)
    .where(
      and(
        eq(worldTags.campaignId, campaignId),
        sql`lower(${worldTags.name}) = ${name.toLowerCase()}`,
        excludeId ? ne(worldTags.id, excludeId) : undefined,
      ),
    )
    .limit(1);

  return Boolean(row);
}

export async function createWorldTagAction(
  _prev: WorldTagActionState,
  formData: FormData,
): Promise<WorldTagActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  if (!canManageWorldTags({ userId: session.user.id, role: session.role })) {
    return { error: "Управлять тегами может только мастер." };
  }

  const name = String(formData.get("name") ?? "").trim().slice(0, WORLD_TAG_NAME_LIMIT);

  if (!name) {
    return { error: "Введите название тега." };
  }

  if (await tagNameTaken(session.campaign.id, name)) {
    return { error: "Такой тег уже есть." };
  }

  try {
    await getDb().insert(worldTags).values({ campaignId: session.campaign.id, name });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "Такой тег уже есть." };
    }

    throw error;
  }

  revalidatePath("/world/tags");
  revalidatePath("/world");
  redirect("/world/tags");
}

export async function renameWorldTagAction(
  _prev: WorldTagActionState,
  formData: FormData,
): Promise<WorldTagActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  if (!canManageWorldTags({ userId: session.user.id, role: session.role })) {
    return { error: "Управлять тегами может только мастер." };
  }

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, WORLD_TAG_NAME_LIMIT);

  if (!name) {
    return { error: "Введите название тега." };
  }

  if (await tagNameTaken(session.campaign.id, name, id)) {
    return { error: "Такой тег уже есть." };
  }

  try {
    await getDb()
      .update(worldTags)
      .set({ name })
      .where(and(eq(worldTags.id, id), eq(worldTags.campaignId, session.campaign.id)));
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "Такой тег уже есть." };
    }

    throw error;
  }

  revalidatePath("/world/tags");
  revalidatePath("/world");
  redirect("/world/tags");
}

export async function deleteWorldTagAction(formData: FormData): Promise<void> {
  const session = await requireSession();

  if (!session.campaign) {
    redirect("/world/tags");
  }

  if (!canManageWorldTags({ userId: session.user.id, role: session.role })) {
    redirect("/world/tags");
  }

  const id = String(formData.get("id") ?? "");

  await getDb()
    .delete(worldTags)
    .where(and(eq(worldTags.id, id), eq(worldTags.campaignId, session.campaign.id)));

  revalidatePath("/world/tags");
  revalidatePath("/world");
  redirect("/world/tags");
}
