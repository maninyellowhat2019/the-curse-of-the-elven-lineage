import {isWorldId} from "@/lib/world-meta";
import {ownCharacter} from "@/lib/play-read";
import {ActionProgress} from "@/components/navigation-progress";
import { mediaUrl } from "@/lib/media-url";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { getTableColumns, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditCharacter } from "@/lib/characters";
import { characterToInput } from "@/lib/character-input";
import { deleteCharacterAction } from "@/lib/actions/characters";
import { CharacterForm } from "@/components/character/character-form";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Редактирование персонажа" };

export default async function EditCharacterPage({ params,searchParams }: { params: Promise<{ id: string }>; searchParams:Promise<{step?:string;saved?:string}> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  if(!isWorldId(id)) notFound();
  const options=await searchParams;
  const start=Number(options.step);
  const [character] = await getDb().select({...getTableColumns(characters),portraitUrl:sql<string>`case when ${characters.portraitUrl} <> '' then 'present' else '' end`}).from(characters).where(ownCharacter(session.campaign.id,session.user.id,id)).limit(1);

  if (!character || character.campaignId !== session.campaign.id) {
    notFound();
  }

  if (!canEditCharacter({ userId: session.user.id, role: session.role }, character)) {
    notFound();
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/heroes" className="text-sm text-muted transition hover:text-ink">
          ← Мои герои
        </Link>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-normal sm:text-4xl">{character.draftStep ? "Черновик · " : ""}{character.name}</h1>
      </div>

      <CharacterForm
        initial={characterToInput({...character,portraitUrl:character.portraitUrl?mediaUrl("characters",character.id,0,"full",character.updatedAt):""})}
        key={[id,character.revision,start].join("-")}
        mode="edit" start={[1,2,3,4].includes(start)?start:1} draftStep={character.draftStep} saved={!!options.saved}
        characterId={character.id}
        revision={character.revision}
        canChooseKind={false}
      />

      <form action={deleteCharacterAction} className="rounded-2xl border border-line bg-panel p-4"><ActionProgress/>
        <p className="text-sm font-medium">Удалить персонажа</p>
        <p className="mt-1 text-sm text-muted">
          Лист, заметки и история будут удалены без возможности восстановления.
        </p>
        <input type="hidden" name="revision" value={character.revision}/><input type="hidden" name="id" value={character.id} />
        <div className="mt-3">
          <ConfirmDeleteButton message="Удалить персонажа? Действие необратимо.">
            Удалить персонажа
          </ConfirmDeleteButton>
        </div>
      </form>
    </div>
  );
}
