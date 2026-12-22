"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useState } from "react";
import Link from "@/components/navigation-progress";
import { createMeetingAction, updateMeetingAction, type MeetingActionState } from "@/lib/actions/meetings";
import { MEETING_SUMMARY_LIMIT, type MeetingInput } from "@/lib/meeting-input";
import { FolioMark } from "@/components/folio";
import { SubmitButton } from "@/components/form";

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-base text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-60";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function MeetingForm({
  initial,
  mode,
  meetingId,
  revision,
  canManageDate,
  today,
}: {
  initial: MeetingInput;
  mode: "create" | "edit";
  meetingId?: string;
  revision?: number;
  canManageDate: boolean;
  today: string;
}) {
  const [value, setValue] = useState<MeetingInput>(initial);
  const [state, formAction, pending] = useActionState<MeetingActionState, FormData>(
    mode === "edit" ? updateMeetingAction : createMeetingAction,
    {},
  );

  function update<K extends keyof MeetingInput>(key: K, next: MeetingInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  return (
    <form action={formAction} noValidate className="space-y-4"><ActionProgress/>
      <input type="hidden" name="payload" value={JSON.stringify(value)} />
      {meetingId ? <><input type="hidden" name="id" value={meetingId} /><input type="hidden" name="revision" value={revision ?? ""} /></> : null}

      {state.error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-ink">
          {state.error}
        </p>
      ) : null}

      <section className="space-y-4 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="folio-section-title font-serif text-xl font-semibold sm:text-2xl">
          <FolioMark kind="moon" className="size-5 text-accent" />
          Запись о встрече
        </h2>
        <Field
          label="Дата встречи"
          hint={
            canManageDate
              ? "Дата прошедшей игры, не позже сегодняшнего дня."
              : "Дату может изменить только автор встречи или мастер."
          }
        >
          <input
            type="date"
            value={value.meetingDate}
            max={today}
            disabled={!canManageDate}
            onChange={(event) => update("meetingDate", event.target.value)}
            className={inputClass}
          />
        </Field>

        <Field
          label="Сюжет прошедшей игры"
          hint={`До ${MEETING_SUMMARY_LIMIT.toLocaleString("ru-RU")} символов. Заполнять и дополнять может любой участник кампании.`}
        >
          <textarea
            value={value.summary}
            rows={16}
            maxLength={MEETING_SUMMARY_LIMIT}
            placeholder="Что произошло на игре: события, решения группы, важные находки и последствия"
            onChange={(event) => update("summary", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:flex-1">
          <SubmitButton pending={pending}>
            {pending
              ? "Сохраняем…"
              : mode === "edit"
                ? "Сохранить изменения"
                : "Создать встречу"}
          </SubmitButton>
        </div>
        <Link
          href={mode === "edit" && meetingId ? `/calendar/${meetingId}` : "/calendar"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-ink transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
