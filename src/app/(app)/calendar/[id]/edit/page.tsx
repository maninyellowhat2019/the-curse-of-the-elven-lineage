import {ActionProgress} from "@/components/navigation-progress";
import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canManageMeeting, formatMeetingDate, todayIsoDate } from "@/lib/calendar";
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
          className="text-sm text-muted transition hover:text-ink"
        >
          ← К встрече
        </Link>
        <div className="mt-4"><ChapterLabel href="/calendar" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">
          Редактирование встречи
        </h1>
      </div>

      <MeetingForm
        initial={meetingToInput(meeting)}
        mode="edit"
        meetingId={meeting.id}
        revision={meeting.revision}
        canManageDate={manageable}
        today={todayIsoDate()}
      />

      {manageable ? (
        <form action={deleteMeetingAction} className="folio-frame rounded-2xl border border-danger/40 bg-panel p-4 sm:p-5"><ActionProgress/>
          <p className="text-sm font-medium">Удалить встречу</p>
          <p className="mt-1 text-sm text-muted">
            Удалить можно только встречу без запросов. Запись исчезнет без возможности
            восстановления.
          </p>
          <input type="hidden" name="id" value={meeting.id} />
          <div className="mt-3">
            <ConfirmDeleteButton kind="meeting" objectName={formatMeetingDate(meeting.meetingDate)}>
              Удалить встречу
            </ConfirmDeleteButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}
