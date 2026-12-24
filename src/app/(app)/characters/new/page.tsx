import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { requireSession } from "@/lib/auth";
import { emptyCharacterInput, MAX_PC_PER_PLAYER } from "@/lib/character-input";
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
        <Link href="/heroes" className="text-sm text-muted transition hover:text-ink">
          ← Мои герои
        </Link>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-normal sm:text-4xl">
          {initialKind === "NPC" ? "Новый NPC" : "Новый персонаж"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          В каждой кампании у вас может быть до {MAX_PC_PER_PLAYER} личных героев, включая черновики.
          {canCreateNpc && " NPC не входят в этот лимит и по умолчанию скрыты от группы."}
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
