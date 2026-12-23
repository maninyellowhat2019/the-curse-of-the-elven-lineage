"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useState } from "react";
import Link from "@/components/navigation-progress";
import { Globe, Lock } from "lucide-react";
import { createRequestAction, type RequestActionState } from "@/lib/actions/requests";
import {
  REQUEST_BODY_LIMIT,
  REQUEST_TITLE_LIMIT,
  type RequestInput,
} from "@/lib/request-input";
import type { Role } from "@/db/schema";
import { FolioMark } from "@/components/folio";
import { SubmitButton } from "@/components/form";

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-base text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

type MeetingOption = { id: string; label: string };
type AssigneeOption = { id: string; name: string; role: Role };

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

export function RequestForm({
  initial,
  meetingOptions,
  assigneeOptions,
}: {
  initial: RequestInput;
  meetingOptions: MeetingOption[];
  assigneeOptions: AssigneeOption[];
}) {
  const [value, setValue] = useState<RequestInput>(initial);
  const [state, formAction, pending] = useActionState<RequestActionState, FormData>(
    createRequestAction,
    {},
  );

  function update<K extends keyof RequestInput>(key: K, next: RequestInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  return (
    <form action={formAction} noValidate className="space-y-4"><ActionProgress/>
      <input type="hidden" name="payload" value={JSON.stringify(value)} />

      {state.error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-ink">
          {state.error}
        </p>
      ) : null}

      <section className="space-y-4 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="folio-section-title font-serif text-xl font-semibold sm:text-2xl">
          <FolioMark kind="moon" className="size-5 text-accent" />
          Встреча и адресат
        </h2>
        <Field label="Встреча" hint="Запрос привязывается к прошедшей игре.">
          <select
            value={value.meetingId}
            onChange={(event) => update("meetingId", event.target.value)}
            className={inputClass}
          >
            <option value="">Выберите встречу</option>
            {meetingOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {value.meetingId&&<p>Вопрос по игре · {meetingOptions.find(v=>v.id===value.meetingId)?.label}</p>}
        <Field label="Адресат" hint="Любой участник кампании, кроме вас. Мастер тоже может быть адресатом.">
          <select
            value={value.assignedTo}
            onChange={(event) => update("assignedTo", event.target.value)}
            className={inputClass}
          >
            <option value="">Выберите участника</option>
            {assigneeOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
                {option.role === "DM" ? " (мастер)" : ""}
              </option>
            ))}
          </select>
        </Field>
      </section>

      <section className="space-y-4 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="folio-section-title font-serif text-xl font-semibold sm:text-2xl">
          <FolioMark kind="moon" className="size-5 text-accent" />
          Содержание запроса
        </h2>
        <Field label="Заголовок" hint={`До ${REQUEST_TITLE_LIMIT} символов`}>
          <input
            type="text"
            value={value.title}
            maxLength={REQUEST_TITLE_LIMIT}
            placeholder="Например, Уточнить правила по укрытию"
            onChange={(event) => update("title", event.target.value)}
            className={inputClass}
          />
        </Field>

        <Field label="Текст" hint={`До ${REQUEST_BODY_LIMIT.toLocaleString("ru-RU")} символов`}>
          <textarea
            value={value.body}
            rows={8}
            maxLength={REQUEST_BODY_LIMIT}
            placeholder="Что нужно уточнить, обсудить или решить"
            onChange={(event) => update("body", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
      </section>

      <section className="space-y-3 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="font-serif text-xl font-semibold">Видимость</h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            className={`folio-journal-choice flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
              value.isPublic
                ? "border-line bg-panel-2 text-muted hover:border-accent/30"
                : "border-accent/50 bg-accent-soft text-ink"
            }`}
          >
            <input
              type="radio"
              name="visibility"
              value="private"
              checked={!value.isPublic}
              onChange={() => update("isPublic", false)}
              className="sr-only"
            />
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="block text-sm font-medium">Личный {!value.isPublic ? <span aria-hidden="true" className="ml-1 text-accent">✓</span> : null}</span>
              <span className="mt-0.5 block text-xs text-muted">Видите только вы и адресат.</span>
            </span>
          </label>

          <label
            className={`folio-journal-choice flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
              value.isPublic
                ? "border-accent/50 bg-accent-soft text-ink"
                : "border-line bg-panel-2 text-muted hover:border-accent/30"
            }`}
          >
            <input
              type="radio"
              name="visibility"
              value="public"
              checked={value.isPublic}
              onChange={() => update("isPublic", true)}
              className="sr-only"
            />
            <Globe className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="block text-sm font-medium">Публичный {value.isPublic ? <span aria-hidden="true" className="ml-1 text-accent">✓</span> : null}</span>
              <span className="mt-0.5 block text-xs text-muted">Виден всем участникам кампании.</span>
            </span>
          </label>
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:flex-1">
          <SubmitButton pending={pending}>
            {pending ? "Сохраняем…" : "Создать запрос"}
          </SubmitButton>
        </div>
        <Link
          href="/calendar/requests"
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-ink transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
