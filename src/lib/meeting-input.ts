import type { Meeting } from "@/db/schema";
import { isIsoDate, todayIsoDate } from "./dates";

export type MeetingInput = {
  /** Дата прошедшей игры, YYYY-MM-DD. */
  meetingDate: string;
  summary: string;
};

export const MEETING_SUMMARY_LIMIT = 20_000;

type ParseResult = { ok: true; value: MeetingInput } | { ok: false; error: string };
type SummaryResult = { ok: true; value: string } | { ok: false; error: string };

function asString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function emptyMeetingInput(): MeetingInput {
  return {
    meetingDate: todayIsoDate(),
    summary: "",
  };
}

export function parseMeetingSummary(raw: unknown): SummaryResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные встречи." };
  }

  const source = raw as Record<string, unknown>;

  return { ok: true, value: asString(source.summary, MEETING_SUMMARY_LIMIT) };
}

export function parseMeetingInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные встречи." };
  }

  const source = raw as Record<string, unknown>;
  const meetingDate = typeof source.meetingDate === "string" ? source.meetingDate.trim() : "";

  if (!isIsoDate(meetingDate)) {
    return { ok: false, error: "Укажите дату встречи." };
  }

  if (meetingDate > todayIsoDate()) {
    return { ok: false, error: "Дата встречи не может быть в будущем." };
  }

  return {
    ok: true,
    value: {
      meetingDate,
      summary: asString(source.summary, MEETING_SUMMARY_LIMIT),
    },
  };
}

export function meetingToInput(meeting: Meeting): MeetingInput {
  return {
    meetingDate: meeting.meetingDate,
    summary: meeting.summary,
  };
}

/** Missing and forged revision values must not silently become zero. */
export function parseMeetingRevision(value: unknown): number | null {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,9})$/.test(value)) return null;
  const revision = Number(value);
  return revision <= 2147483647 ? revision : null;
}
