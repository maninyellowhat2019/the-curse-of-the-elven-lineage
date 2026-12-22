import {ActionProgress} from "@/components/navigation-progress";
import { mediaUrl } from "@/lib/media-url";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canSeePrivateSheet, canViewCharacter, isCharacterOwner } from "@/lib/characters";
import { CharacterSheet } from "@/components/character/character-sheet";
import { PendingButton } from "@/components/pending-button";
import { setActiveCharacterAction, duplicateCharacterAction } from "@/lib/actions/characters";
import { Pencil } from "lucide-react";

export const metadata: Metadata = { title: "Персонаж" };

export default async function CharacterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{error?:string}> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const [character] = await getDb().select({...getTableColumns(characters),portraitUrl:sql<string>`case when ${characters.portraitUrl} <> '' then 'present' else '' end`}).from(characters).where(eq(characters.id, id)).limit(1);

  if (!character || character.campaignId !== session.campaign.id) {
    notFound();
  }

  const viewer = { userId: session.user.id, role: session.role };

  if (!canViewCharacter(viewer, character)) {
    notFound();
  }

  const {error} = await searchParams;
  const isOwner = isCharacterOwner(viewer, character);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/characters" className="text-sm text-muted transition hover:text-ink">
          ← Персонажи
        </Link>

        {isOwner ? (
          <Link
            href={`/characters/${character.id}/edit`}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
          >
            <Pencil className="size-4" />
            Редактировать
          </Link>
        ) : null}
      </div>

      {error==="duplicate" && <p role="alert" className="text-danger-ink">Не удалось создать копию. Проверьте лимит в 5 персонажей.</p>}
      {isOwner && <div className="flex flex-wrap gap-2">
        {character.kind==="PC" && <form action={setActiveCharacterAction}><ActionProgress/><input type="hidden" name="id" value={character.id}/><PendingButton className="rounded-xl border border-line bg-panel px-3 py-2 text-sm">{character.isActive?"★ Активный — снять выбор":"☆ Сделать активным"}</PendingButton></form>}
        <form action={duplicateCharacterAction}><ActionProgress/><input type="hidden" name="id" value={character.id}/><PendingButton className="rounded-xl border border-line bg-panel px-3 py-2 text-sm">Создать копию</PendingButton></form>
      </div>}
      <CharacterSheet
        character={{...character,portraitUrl:character.portraitUrl?mediaUrl("characters",character.id,0,"full",character.updatedAt):""}}
        isOwner={isOwner}
        privateVisible={canSeePrivateSheet(viewer, character)}
      />
    </div>
  );
}
