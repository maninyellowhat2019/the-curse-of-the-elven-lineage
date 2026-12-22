import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { requireSession } from "@/lib/auth";
import { todayIsoDate } from "@/lib/calendar";
import { emptyMeetingInput } from "@/lib/meeting-input";
import { MeetingForm } from "@/components/calendar/meeting-form";

export const metadata: Metadata = { title: "Новая встреча" };

export default async function NewMeetingPage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/calendar" className="text-sm text-muted transition hover:text-ink">
          ← Календарь
        </Link>
        <div className="mt-4"><ChapterLabel href="/calendar" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Новая встреча</h1>
        <p className="mt-1 text-sm text-muted">
          Запись о прошедшей игре. Дату потом сможет изменить автор записи или мастер, а сюжет
          может дополнять любой участник кампании.
        </p>
      </div>

      <MeetingForm
        initial={emptyMeetingInput()}
        mode="create"
        canManageDate
        today={todayIsoDate()}
      />
    </div>
  );
}
