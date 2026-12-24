import {isWorldId} from "@/lib/world-meta";
import {ownCharacter} from "@/lib/play-read";
import { mediaUrl } from "@/lib/media-url";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { getTableColumns, sql } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditCharacter } from "@/lib/characters";
import { characterToInput } from "@/lib/character-input";
import { CharacterForm } from "@/components/character/character-form";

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

  if (!character.draftStep) redirect("/game/"+id+"?profile=1");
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
    </div>
  );
}
