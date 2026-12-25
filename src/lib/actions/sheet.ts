"use server";

import { databaseFailure } from "@/lib/safe-error";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { characters as c } from "@/db/schema";
import { ownCharacter } from "@/lib/play-read";
import { requireSession } from "@/lib/auth";
import { isWorldId } from "@/lib/world-meta";
import { storeImage } from "@/lib/media-storage.mjs";
import { mediaUrl } from "@/lib/media-url";
import type { Change } from "@/lib/sheet";
import { Invalid, parseSection } from "@/lib/sheet-sections";
type Result = {
  change: Change;
  error?: never;
} | {
  error: string;
  conflict?: boolean;
  change?: never;
};
const stale = {
  error: "Лист изменился на другом устройстве. Ваш ввод сохранён в этом окне. Сверьте изменения перед повтором.",
  conflict: true
};
export async function saveSection(data: FormData): Promise<Result> {
  try {
    const {
      campaign,
      user
    } = await requireSession();
    const id = data.get("id"),
      version = data.get("revision");
    if (!campaign || !isWorldId(id) || typeof version !== "string" || !/^\d{1,10}$/.test(version) || Number(version) >= 2147483647) return {
      error: "Лист недоступен."
    };
    const revision = Number(version);
    const scope = and(ownCharacter(campaign.id, user.id, id), eq(c.draftStep, 0), eq(c.revision, revision));
    const kind = data.get("section");
    const db = getDb();
    const now = new Date();
    const section = parseSection(data);
    const {
      fields,
      expressions,
      entry,
      portrait
    } = section;
    let guard = section.guard;
    if (portrait) {
      const [allowed] = await db.select({
        id: c.id
      }).from(c).where(scope);
      if (!allowed) return stale;
      try {
        fields.portraitUrl = await storeImage(portrait, campaign.id);
      } catch {
        return {
          error: "Не удалось сохранить портрет. Проверьте изображение и повторите попытку."
        };
      }
    } else if (portrait === "") fields.portraitUrl = "";
    if (["mana", "magic", "spells", "dc", "bonus"].includes(String(kind))) guard = and(guard, eq(c.usesMagic, true));
    const [saved] = await db.update(c).set({
      ...fields,
      ...expressions,
      revision: revision + 1,
      updatedAt: now
    }).where(and(scope, guard)).returning({
      revision: c.revision,
      hitDiceSpent: c.hitDiceSpent,
      ...(kind === "ability" ? {
        abilities: c.abilities,
        saveProfs: c.saveProfs,
        skillProfs: c.skillProfs
      } : {})
    });
    if (!saved) return stale;
    if (fields.portraitUrl) fields.portraitUrl = mediaUrl("characters", id, 0, "full", now);
    return {
      change: {
        fields: {
          ...fields,
          ...saved
        },
        entry
      }
    };
  } catch (error) {
    if (error instanceof Invalid) return { error: error.message };
    return databaseFailure("saveSection", error);
  }
}
