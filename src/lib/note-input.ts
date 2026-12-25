import type { Note } from "@/db/schema";

export type NoteInput = {
  title: string;
  body: string;
  /** true — заметку видят все участники кампании, false — только автор. */
  isPublic: boolean;
};

export const NOTE_TITLE_LIMIT = 120;
export const NOTE_BODY_LIMIT = 10_000;

type ParseResult = { ok: true; value: NoteInput } | { ok: false; error: string };

function asString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function emptyNoteInput(isPublic = false): NoteInput {
  return {
    title: "",
    body: "",
    isPublic,
  };
}

export function parseNoteInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные заметки." };
  }

  const source = raw as Record<string, unknown>;
  if ((typeof source.title === "string" && source.title.length > NOTE_TITLE_LIMIT) ||
      (typeof source.body === "string" && source.body.length > NOTE_BODY_LIMIT))
    return {ok:false,error:"Заголовок или текст заметки превышает допустимую длину."};
  const title = asString(source.title, NOTE_TITLE_LIMIT).trim();

  if (!title) {
    return { ok: false, error: "Укажите заголовок заметки." };
  }

  return {
    ok: true,
    value: {
      title,
      body: asString(source.body, NOTE_BODY_LIMIT),
      isPublic: source.isPublic === true,
    },
  };
}

export function noteToInput(note: Note): NoteInput {
  return {
    title: note.title,
    body: note.body,
    isPublic: note.isPublic,
  };
}
