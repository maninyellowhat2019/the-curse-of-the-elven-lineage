"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Globe, Lock } from "lucide-react";
import { createNoteAction, updateNoteAction, type NoteActionState } from "@/lib/actions/notes";
import { NOTE_BODY_LIMIT, NOTE_TITLE_LIMIT, type NoteInput } from "@/lib/note-input";
import { SubmitButton } from "@/components/form";

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-zinc-500">{hint}</span> : null}
    </label>
  );
}

export function NoteForm({
  initial,
  mode,
  noteId,
}: {
  initial: NoteInput;
  mode: "create" | "edit";
  noteId?: string;
}) {
  const [value, setValue] = useState<NoteInput>(initial);
  const [state, formAction, pending] = useActionState<NoteActionState, FormData>(
    mode === "edit" ? updateNoteAction : createNoteAction,
    {},
  );

  function update<K extends keyof NoteInput>(key: K, next: NoteInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  return (
    <form action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="payload" value={JSON.stringify(value)} />
      {noteId ? <input type="hidden" name="id" value={noteId} /> : null}

      {state.error ? (
        <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {state.error}
        </p>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <Field label="Заголовок" hint={`До ${NOTE_TITLE_LIMIT} символов`}>
          <input
            type="text"
            value={value.title}
            maxLength={NOTE_TITLE_LIMIT}
            placeholder="Например, Итоги встречи № 12"
            onChange={(event) => update("title", event.target.value)}
            className={inputClass}
          />
        </Field>

        <Field label="Текст" hint={`До ${NOTE_BODY_LIMIT.toLocaleString("ru-RU")} символов`}>
          <textarea
            value={value.body}
            rows={14}
            maxLength={NOTE_BODY_LIMIT}
            placeholder="Что произошло, что важно не забыть, что обсудить на следующей игре"
            onChange={(event) => update("body", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Видимость</p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
              value.isPublic
                ? "border-line bg-panel-2 text-zinc-400 hover:border-accent/30"
                : "border-accent/50 bg-accent-soft text-zinc-100"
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
              <span className="block text-sm font-medium">Личная</span>
              <span className="mt-0.5 block text-xs text-zinc-500">Видите только вы, даже мастер.</span>
            </span>
          </label>

          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
              value.isPublic
                ? "border-accent/50 bg-accent-soft text-zinc-100"
                : "border-line bg-panel-2 text-zinc-400 hover:border-accent/30"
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
              <span className="block text-sm font-medium">Публичная</span>
              <span className="mt-0.5 block text-xs text-zinc-500">Видна всем участникам кампании.</span>
            </span>
          </label>
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:flex-1">
          <SubmitButton pending={pending}>
            {pending ? "Сохраняем…" : mode === "edit" ? "Сохранить изменения" : "Создать заметку"}
          </SubmitButton>
        </div>
        <Link
          href={mode === "edit" && noteId ? `/notes/${noteId}` : "/notes"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-zinc-300 transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
