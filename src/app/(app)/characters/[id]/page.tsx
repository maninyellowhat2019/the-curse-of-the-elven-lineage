import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { characters, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canSeePrivateSheet, canViewCharacter, isCharacterOwner } from "@/lib/characters";
import { CharacterSheet } from "@/components/character/character-sheet";
import { Pencil } from "lucide-react";

export const metadata: Metadata = { title: "Персонаж" };

export default async function CharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const [row] = await getDb()
    .select({ character: characters, ownerName: users.displayName })
    .from(characters)
    .innerJoin(users, eq(users.id, characters.ownerId))
    .where(eq(characters.id, id))
    .limit(1);

  if (!row || row.character.campaignId !== session.campaign.id) {
    notFound();
  }

  const viewer = { userId: session.user.id, role: session.role };

  if (!canViewCharacter(viewer, row.character)) {
    notFound();
  }

  const isOwner = isCharacterOwner(viewer, row.character);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/characters" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Персонажи
        </Link>

        {isOwner ? (
          <Link
            href={`/characters/${row.character.id}/edit`}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
          >
            <Pencil className="size-4" />
            Редактировать
          </Link>
        ) : null}
      </div>

      <CharacterSheet
        character={row.character}
        ownerName={row.ownerName}
        isOwner={isOwner}
        privateVisible={canSeePrivateSheet(viewer, row.character)}
      />
    </div>
  );
}
