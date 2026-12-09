import type { Metadata } from "next";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canManageMeeting, todayIsoDate } from "@/lib/calendar";
import { meetingToInput } from "@/lib/meeting-input";
import { deleteMeetingAction } from "@/lib/actions/meetings";
import { MeetingForm } from "@/components/calendar/meeting-form";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Редактирование встречи" };

export default async function EditMeetingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const [meeting] = await getDb()
    .select()
    .from(meetings)
    .where(and(eq(meetings.id, id), eq(meetings.campaignId, session.campaign.id)))
    .limit(1);

  if (!meeting) {
    notFound();
  }

  const viewer = { userId: session.user.id, role: session.role };
  const manageable = canManageMeeting(viewer, meeting);

  return (
    <div className="space-y-5">
      <div>
        <Link
          href={`/calendar/${meeting.id}`}
          className="text-sm text-zinc-400 transition hover:text-zinc-200"
        >
          ← К встрече
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Редактирование встречи
        </h1>
      </div>

      <MeetingForm
        initial={meetingToInput(meeting)}
        mode="edit"
        meetingId={meeting.id}
        canManageDate={manageable}
        today={todayIsoDate()}
      />

      {manageable ? (
        <form action={deleteMeetingAction} className="rounded-2xl border border-line bg-panel p-4">
          <p className="text-sm font-medium">Удалить встречу</p>
          <p className="mt-1 text-sm text-zinc-400">
            Удалить можно только встречу без запросов. Запись исчезнет без возможности
            восстановления.
          </p>
          <input type="hidden" name="id" value={meeting.id} />
          <div className="mt-3">
            <ConfirmDeleteButton message="Удалить запись о встрече? Действие необратимо.">
              Удалить встречу
            </ConfirmDeleteButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}
