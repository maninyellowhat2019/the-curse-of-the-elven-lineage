"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useState, useRef } from "react";
import Link from "@/components/navigation-progress";
import { Globe, Lock } from "lucide-react";
import { createNoteAction, updateNoteAction, type NoteActionState } from "@/lib/actions/notes";
import { NOTE_BODY_LIMIT, NOTE_TITLE_LIMIT, type NoteInput } from "@/lib/note-input";
import { FolioMark } from "@/components/folio";
import { SubmitButton } from "@/components/form";

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-base text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function NoteForm({
  initial,
  mode,
  revision,
  noteId,
}: {
  initial: NoteInput;
  mode: "create" | "edit";
  revision?: number;
  noteId?: string;
}) {
  const editor=useRef<HTMLTextAreaElement>(null);
  const [baseRevision] = useState(revision);
  const [value, setValue] = useState<NoteInput>(initial);
  const [state, formAction, pending] = useActionState<NoteActionState, FormData>(
    mode === "edit" ? updateNoteAction : createNoteAction,
    {},
  );

  function update<K extends keyof NoteInput>(key: K, next: NoteInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  function format(prefix:string,suffix=""){
    const input=editor.current;if(!input)return;
    const a=input.selectionStart,b=input.selectionEnd;
    const selection=value.body.slice(a,b);
    const next=value.body.slice(0,a)+prefix+selection+suffix+value.body.slice(b);
    if(next.length<=NOTE_BODY_LIMIT){update("body",next);requestAnimationFrame(()=>{input.focus();input.setSelectionRange(a+prefix.length,a+prefix.length+selection.length);});}
  }
  return (
    <form action={formAction} noValidate className="space-y-4"><ActionProgress/>
      {value.isPublic&&!initial.isPublic&&<label className="paper24 pad24 flex items-center gap-2">
        <input type="checkbox" name="publish" value="yes"/>Подтверждаю публикацию заметки для всей группы
      </label>}
      <input type="hidden" name="revision" value={baseRevision ?? ""} />
      <input type="hidden" name="payload" value={JSON.stringify(value)} />
      {noteId ? <input type="hidden" name="id" value={noteId} /> : null}

      {state.error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-ink">
          {state.error}
        </p>
      ) : null}

      <section className="space-y-4 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="folio-section-title font-serif text-xl font-semibold sm:text-2xl">
          <FolioMark kind="quill" className="size-5 text-accent" />
          Рукопись
        </h2>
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

        <div className="flex flex-wrap gap-2" aria-label="Форматирование">
          {[["Жирный","**","**"],["Курсив","_","_"],["Заголовок", "\n## ",""],["Список", "\n- ",""],["Чек-лист", "\n- [ ] ",""]].map(([label,prefix,suffix])=><button key={label} type="button" className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm" onClick={()=>format(prefix,suffix)}>{label}</button>)}
        </div>
        <Field label="Текст" hint={`До ${NOTE_BODY_LIMIT.toLocaleString("ru-RU")} символов`}>
          <textarea
            ref={editor}
            value={value.body}
            rows={14}
            maxLength={NOTE_BODY_LIMIT}
            placeholder="Что произошло, что важно не забыть, что обсудить на следующей игре"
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
              <span className="block text-sm font-medium">Личная {!value.isPublic ? <span aria-hidden="true" className="ml-1 text-accent">✓</span> : null}</span>
              <span className="mt-0.5 block text-xs text-muted">Видите только вы, даже мастер.</span>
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
              <span className="block text-sm font-medium">Публичная {value.isPublic ? <span aria-hidden="true" className="ml-1 text-accent">✓</span> : null}</span>
              <span className="mt-0.5 block text-xs text-muted">Видна всем участникам кампании.</span>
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
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-ink transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
