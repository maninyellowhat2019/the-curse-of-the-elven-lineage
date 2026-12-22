import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { requireSession } from "@/lib/auth";
import { emptyNoteInput } from "@/lib/note-input";
import { NoteForm } from "@/components/note/note-form";

export const metadata: Metadata = { title: "Новая заметка" };

export default async function NewNotePage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/notes" className="text-sm text-muted transition hover:text-ink">
          ← Заметки
        </Link>
        <div className="mt-4"><ChapterLabel href="/notes" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Новая заметка</h1>
        <p className="mt-1 text-sm text-muted">
          По умолчанию заметка личная — её видите только вы. Публичную увидят все участники кампании.
        </p>
      </div>

      <NoteForm initial={emptyNoteInput()} mode="create" />
    </div>
  );
}
