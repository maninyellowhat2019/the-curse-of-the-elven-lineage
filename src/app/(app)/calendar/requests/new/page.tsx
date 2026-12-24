import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { requireSession } from "@/lib/auth";
import { loadAssigneeOptions, loadMeetingOptions } from "@/lib/calendar";
import { emptyRequestInput } from "@/lib/request-input";
import { RequestForm } from "@/components/calendar/request-form";

export const metadata: Metadata = { title: "Новый запрос" };

export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ meeting?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const [meetingOptions, assigneeOptions] = await Promise.all([
    loadMeetingOptions(session.campaign.id),
    loadAssigneeOptions(session.campaign.id, session.user.id),
  ]);

  const defaultMeeting = meetingOptions.some((option) => option.id === params.meeting)
    ? params.meeting!
    : "";

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/calendar/requests"
          className="text-sm text-muted transition hover:text-ink"
        >
          ← Запросы
        </Link>
        <div className="mt-4"><ChapterLabel href="/calendar" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Новый запрос</h1>
        <p className="mt-1 text-sm text-muted">
          Запрос привязывается к прошедшей встрече и адресуется любому участнику кампании,
          кроме вас. По умолчанию запрос личный — его видите только вы и адресат.
        </p>
      </div>

      {params.meeting&&!defaultMeeting&&<p role="alert">Эта встреча недоступна. Выберите другую дату.</p>}
      {meetingOptions.length === 0 ? (
        <div className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-8 text-center">
          <p className="text-sm text-muted">
            Сначала добавьте запись о прошедшей встрече — запрос создаётся по ней.
          </p>
          <Link
            href="/calendar/new"
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            Добавить встречу
          </Link>
        </div>
      ) : assigneeOptions.length === 0 ? (
        <div className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-8 text-center">
          <p className="text-sm text-muted">
            В кампании нет других участников, кому можно адресовать запрос.
          </p>
        </div>
      ) : (
        <RequestForm
          initial={emptyRequestInput(defaultMeeting)}
          meetingOptions={meetingOptions}
          assigneeOptions={assigneeOptions}
        />
      )}
    </div>
  );
}
