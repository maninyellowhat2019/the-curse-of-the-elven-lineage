export type RequestInput = {
  meetingId: string;
  /** id участника-адресата. Не может совпадать с создателем. */
  assignedTo: string;
  title: string;
  body: string;
  /** true — запрос видят все, false — только создатель и адресат. */
  isPublic: boolean;
};

export const REQUEST_TITLE_LIMIT = 120;
export const REQUEST_BODY_LIMIT = 2_000;
export const REQUEST_ANSWER_LIMIT = 5_000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ParseResult = { ok: true; value: RequestInput } | { ok: false; error: string };

function asString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function emptyRequestInput(meetingId = ""): RequestInput {
  return {
    meetingId,
    assignedTo: "",
    title: "",
    body: "",
    isPublic: false,
  };
}

export function parseRequestInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные запроса." };
  }

  const source = raw as Record<string, unknown>;
  const title = asString(source.title, REQUEST_TITLE_LIMIT).trim();

  if (!title) {
    return { ok: false, error: "Укажите заголовок запроса." };
  }

  const meetingId = typeof source.meetingId === "string" ? source.meetingId.trim() : "";

  if (!UUID_PATTERN.test(meetingId)) {
    return { ok: false, error: "Выберите встречу." };
  }

  const assignedTo = typeof source.assignedTo === "string" ? source.assignedTo.trim() : "";

  if (!UUID_PATTERN.test(assignedTo)) {
    return { ok: false, error: "Выберите адресата запроса." };
  }

  return {
    ok: true,
    value: {
      meetingId,
      assignedTo,
      title,
      body: asString(source.body, REQUEST_BODY_LIMIT),
      isPublic: source.isPublic === true,
    },
  };
}

/** Текст ответа: обрезаем по лимиту и убираем пустые края. */
export function normalizeAnswer(value: unknown): string {
  return asString(value, REQUEST_ANSWER_LIMIT).trim();
}
