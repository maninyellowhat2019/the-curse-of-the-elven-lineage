"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { meetings, requests } from "@/db/schema";
import { canManageMeeting } from "@/lib/calendar";
import { parseMeetingInput, parseMeetingSummary, parseMeetingRevision } from "@/lib/meeting-input";
import { requireSession, type Session } from "@/lib/auth";

export type MeetingActionState = { error?: string };

function readPayload(formData: FormData): unknown {
  const raw = formData.get("payload");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function loadMeeting(session: Session, id: string) {
  if (!session.campaign) {
    return null;
  }

  const [meeting] = await getDb()
    .select()
    .from(meetings)
    .where(and(eq(meetings.id, id), eq(meetings.campaignId, session.campaign.id)))
    .limit(1);

  return meeting ?? null;
}

export async function createMeetingAction(
  _prev: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseMeetingInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const [created] = await getDb()
    .insert(meetings)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
    })
    .returning({ id: meetings.id });

  revalidatePath("/calendar");
  redirect(`/calendar/${created.id}`);
}

export async function updateMeetingAction(
  _prev: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const meeting = await loadMeeting(session, id);

  if (!meeting || !session.campaign) {
    return { error: "Встреча не найдена." };
  }
  const revision = parseMeetingRevision(formData.get("revision"));
  if (revision === null || revision !== meeting.revision) {
    return { error: "Встреча уже изменена. Скопируйте свой текст, откройте актуальную версию и объедините изменения вручную." };
  }
  const condition = and(eq(meetings.id, id), eq(meetings.campaignId, session.campaign.id), eq(meetings.revision, revision));

  const viewer = { userId: session.user.id, role: session.role };
  const db = getDb();

  let saved: { id: string }[];
  if (canManageMeeting(viewer, meeting)) {
    const parsed = parseMeetingInput(readPayload(formData));

    if (!parsed.ok) {
      return { error: parsed.error };
    }

    saved = await db
      .update(meetings)
      .set({ ...parsed.value, updatedAt: new Date(), revision: sql`${meetings.revision} + 1` })
      .where(condition).returning({ id: meetings.id });
  } else {
    // Сюжет правит любой участник, а дату — только автор встречи или мастер.
    const parsed = parseMeetingSummary(readPayload(formData));

    if (!parsed.ok) {
      return { error: parsed.error };
    }

    saved = await db
      .update(meetings)
      .set({ summary: parsed.value, updatedAt: new Date(), revision: sql`${meetings.revision} + 1` })
      .where(condition).returning({ id: meetings.id });
  }

  if (!saved.length) return { error: "Встреча уже изменена. Скопируйте свой текст, откройте актуальную версию и объедините изменения вручную." };
  revalidatePath("/calendar");
  revalidatePath(`/calendar/${id}`);
  redirect(`/calendar/${id}`);
}

export async function deleteMeetingAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const meeting = await loadMeeting(session, id);

  if (!meeting) {
    redirect("/calendar");
  }

  if (!canManageMeeting({ userId: session.user.id, role: session.role }, meeting)) {
    redirect(`/calendar/${id}`);
  }

  const db = getDb();
  const [linked] = await db
    .select({ id: requests.id })
    .from(requests)
    .where(eq(requests.meetingId, id))
    .limit(1);

  if (linked) {
    redirect(`/calendar/${id}?error=requests`);
  }

  await db.delete(meetings).where(eq(meetings.id, id));
  revalidatePath("/calendar");
  redirect("/calendar");
}
