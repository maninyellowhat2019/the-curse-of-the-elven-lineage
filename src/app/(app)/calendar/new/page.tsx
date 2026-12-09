import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { todayIsoDate } from "@/lib/calendar";
import { emptyMeetingInput } from "@/lib/meeting-input";
import { MeetingForm } from "@/components/calendar/meeting-form";

export const metadata: Metadata = { title: "Новая встреча" };

export default async function NewMeetingPage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/calendar" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Календарь
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Новая встреча</h1>
        <p className="mt-1 text-sm text-zinc-400">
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
