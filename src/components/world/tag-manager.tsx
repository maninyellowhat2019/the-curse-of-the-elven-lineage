"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import {
  createWorldTagAction,
  deleteWorldTagAction,
  renameWorldTagAction,
  type WorldTagActionState,
} from "@/lib/actions/world-tags";
import { WORLD_TAG_NAME_LIMIT } from "@/lib/world-input";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

const inputClass =
  "min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function ErrorText({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p role="alert" className="w-full text-sm text-red-300">
      {message}
    </p>
  );
}

function TagRow({ tag }: { tag: { id: string; name: string; count: number } }) {
  const [state, formAction, pending] = useActionState<WorldTagActionState, FormData>(
    renameWorldTagAction,
    {},
  );

  return (
    <li className="rounded-xl border border-line bg-panel-2 p-3">
      <form action={formAction} className="flex flex-wrap items-center gap-2"><ActionProgress/>
        <input type="hidden" name="id" value={tag.id} />
        <input
          type="text"
          name="name"
          defaultValue={tag.name}
          maxLength={WORLD_TAG_NAME_LIMIT}
          aria-label={`Название тега ${tag.name}`}
          className={inputClass}
        />
        <span className="text-xs text-zinc-500">{tag.count} статей</span>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl border border-line bg-panel px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40 disabled:opacity-60"
        >
          {pending ? "Сохраняем…" : "Переименовать"}
        </button>
      </form>

      <ErrorText message={state.error} />

      <form action={deleteWorldTagAction} className="mt-2"><ActionProgress/>
        <input type="hidden" name="id" value={tag.id} />
        <ConfirmDeleteButton
          message={`Удалить тег «${tag.name}»? Он исчезнет из всех статей.`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 transition hover:bg-red-500/20"
        >
          <Trash2 className="size-3.5" />
          Удалить тег
        </ConfirmDeleteButton>
      </form>
    </li>
  );
}

export function TagManager({ tags }: { tags: { id: string; name: string; count: number }[] }) {
  const [state, formAction, pending] = useActionState<WorldTagActionState, FormData>(
    createWorldTagAction,
    {},
  );

  return (
    <div className="space-y-5">
      <form
        action={formAction}
        className="space-y-2 rounded-2xl border border-line bg-panel p-4 sm:p-5"
      ><ActionProgress/>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Новый тег
          </span>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              name="name"
              maxLength={WORLD_TAG_NAME_LIMIT}
              placeholder="Например, торговля"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={pending}
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90 disabled:opacity-60"
            >
              {pending ? "Добавляем…" : "Добавить"}
            </button>
          </div>
        </label>
        <ErrorText message={state.error} />
      </form>

      {tags.length === 0 ? (
        <p className="rounded-2xl border border-line bg-panel p-4 text-sm text-zinc-500">
          Тегов пока нет.
        </p>
      ) : (
        <ul className="space-y-2">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} />
          ))}
        </ul>
      )}
    </div>
  );
}
