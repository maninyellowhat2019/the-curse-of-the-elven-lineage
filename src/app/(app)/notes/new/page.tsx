import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { emptyNoteInput } from "@/lib/note-input";
import { NoteForm } from "@/components/note/note-form";

export const metadata: Metadata = { title: "Новая заметка" };

export default async function NewNotePage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/notes" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Заметки
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Новая заметка</h1>
        <p className="mt-1 text-sm text-zinc-400">
          По умолчанию заметка личная — её видите только вы. Публичную увидят все участники кампании.
        </p>
      </div>

      <NoteForm initial={emptyNoteInput()} mode="create" />
    </div>
  );
}
