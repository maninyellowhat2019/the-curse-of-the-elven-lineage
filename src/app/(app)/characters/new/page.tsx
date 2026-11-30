import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { emptyCharacterInput } from "@/lib/character-input";
import { isDm } from "@/lib/permissions";
import { CharacterForm } from "@/components/character/character-form";

export const metadata: Metadata = { title: "Новый персонаж" };

export default async function NewCharacterPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const session = await requireSession();
  const { kind } = await searchParams;
  const canCreateNpc = isDm(session.role);
  const initialKind = kind === "npc" && canCreateNpc ? "NPC" : "PC";

  return (
    <div className="space-y-5">
      <div>
        <Link href="/characters" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Персонажи
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {initialKind === "NPC" ? "Новый NPC" : "Новый персонаж"}
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          {initialKind === "NPC"
            ? "NPC видят все участники кампании."
            : "Лимит — 5 личных персонажей на аккаунт."}
        </p>
      </div>

      <CharacterForm
        initial={emptyCharacterInput(initialKind)}
        mode="create"
        canChooseKind={canCreateNpc}
      />
    </div>
  );
}
