"use server";

import { databaseFailure } from "@/lib/safe-error";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { visibleNpc } from "@/lib/meeting-links";
import { worldVisibilityFilter, isWorldId } from "@/lib/world";
import { meetings, requests, characters, items, worldArticles, meetingCharacterLinks, meetingItemLinks, meetingWorldLinks } from "@/db/schema";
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
  try {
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

    revalidatePath("/");
    revalidatePath("/calendar");
    redirect(`/calendar/${created.id}`);
  } catch (error) {
    return databaseFailure("createMeetingAction", error);
  }
}

export async function updateMeetingAction(
  _prev: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  try {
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
    revalidatePath("/");
    revalidatePath("/calendar");
    revalidatePath(`/calendar/${id}`);
    redirect(`/calendar/${id}`);
  } catch (error) {
    return databaseFailure("updateMeetingAction", error);
  }
}

export async function deleteMeetingAction(formData: FormData): Promise<void> {
  try {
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
    revalidatePath("/");
    revalidatePath("/calendar");
    redirect("/calendar");
  } catch (error) {
    throw new Error(databaseFailure("deleteMeetingAction", error).error);
  }
}

export async function changeMeetingLinkAction(_prev:MeetingActionState,formData:FormData):Promise<MeetingActionState>{
  try {
   const session=await requireSession(),id=formData.get("id"),target=formData.get("target"),kind=formData.get("kind"),op=formData.get("op");
   if(!session.campaign||!isWorldId(id)||!isWorldId(target)||!["world","npc","item"].includes(String(kind))||!["add","remove"].includes(String(op))) return {error:"Некорректная связь."};
   const rev=parseMeetingRevision(formData.get("revision"));
   if(rev===null)return {error:"Обновите страницу."};
   const campaign=session.campaign.id,viewer={userId:session.user.id,role:session.role};
   const result=await getDb().transaction(async tx=>{
    const [meeting]=await tx.select({revision:meetings.revision}).from(meetings).where(and(eq(meetings.id,id),eq(meetings.campaignId,campaign))).for("update");
    if(!meeting||meeting.revision!==rev)return "Встреча изменена. Обновите страницу.";
    if(kind==="world"){
      const [row]=await tx.select({id:worldArticles.id}).from(worldArticles).where(and(eq(worldArticles.id,target),eq(worldArticles.campaignId,campaign),worldVisibilityFilter(viewer)));
      if(!row)return "Статья недоступна.";
      if(op==="add")await tx.insert(meetingWorldLinks).values({meetingId:id,articleId:target}).onConflictDoNothing();
      else await tx.delete(meetingWorldLinks).where(and(eq(meetingWorldLinks.meetingId,id),eq(meetingWorldLinks.articleId,target)));
    }else if(kind==="npc"){
      const [row]=await tx.select({id:characters.id}).from(characters).where(and(eq(characters.id,target),visibleNpc(campaign,viewer)));
      if(!row)return "NPC недоступен.";
      if(op==="add")await tx.insert(meetingCharacterLinks).values({meetingId:id,characterId:target}).onConflictDoNothing();
      else await tx.delete(meetingCharacterLinks).where(and(eq(meetingCharacterLinks.meetingId,id),eq(meetingCharacterLinks.characterId,target)));
    }else{
      const [row]=await tx.select({id:items.id}).from(items).where(and(eq(items.id,target),eq(items.campaignId,campaign)));
      if(!row)return "Предмет недоступен.";
      if(op==="add")await tx.insert(meetingItemLinks).values({meetingId:id,itemId:target}).onConflictDoNothing();
      else await tx.delete(meetingItemLinks).where(and(eq(meetingItemLinks.meetingId,id),eq(meetingItemLinks.itemId,target)));
    }
    await tx.update(meetings).set({updatedAt:new Date(),revision:sql`${meetings.revision}+1`}).where(eq(meetings.id,id));
    return null;
   });
   if(result)return {error:result};
   revalidatePath("/");revalidatePath("/calendar");revalidatePath(`/calendar/${id}`);return {};
  } catch (error) {
    return databaseFailure("changeMeetingLinkAction", error);
  }
}
