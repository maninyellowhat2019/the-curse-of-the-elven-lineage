const meetingDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Формат даты встречи для интерфейса. На вход — строка YYYY-MM-DD. */
export function formatMeetingDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return meetingDateFormatter.format(date);
}

export function formatCalendarDateTime(value: Date): string {
  return dateTimeFormatter.format(value);
}

export function textExcerpt(body: string, max = 180): string {
  const text = body.replace(/\s+/g, " ").trim();

  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Сегодняшняя дата в формате YYYY-MM-DD по локальному времени сервера. */
export function todayIsoDate(): string {
  const now = new Date();

  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Проверка, что строка — реальная дата в формате YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
