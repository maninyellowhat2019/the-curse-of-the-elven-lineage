"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { meetings, memberships, requests } from "@/db/schema";
import { canDeleteRequest, canRespondRequest } from "@/lib/calendar";
import { normalizeAnswer, parseRequestInput } from "@/lib/request-input";
import { isWorldId } from "@/lib/world-meta";
import { requireSession, type Session } from "@/lib/auth";

export type RequestActionState = { error?: string };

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

async function loadRequest(session: Session, id: string) {
  if (!session.campaign || !isWorldId(id)) {
    return null;
  }

  const [request] = await getDb()
    .select()
    .from(requests)
    .where(and(eq(requests.id, id), eq(requests.campaignId, session.campaign.id)))
    .limit(1);

  return request ?? null;
}

export async function createRequestAction(
  _prev: RequestActionState,
  formData: FormData,
): Promise<RequestActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseRequestInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  if (parsed.value.assignedTo === session.user.id) {
    return { error: "Нельзя адресовать запрос самому себе." };
  }

  const db = getDb();
  const [meeting] = await db
    .select({ id: meetings.id })
    .from(meetings)
    .where(
      and(
        eq(meetings.id, parsed.value.meetingId),
        eq(meetings.campaignId, session.campaign.id),
      ),
    )
    .limit(1);

  if (!meeting) {
    return { error: "Выбранная встреча недоступна." };
  }

  const [assignee] = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.campaignId, session.campaign.id),
        eq(memberships.userId, parsed.value.assignedTo),
      ),
    )
    .limit(1);

  if (!assignee) {
    return { error: "Выбранный участник недоступен." };
  }

  const [created] = await db
    .insert(requests)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
    })
    .returning({ id: requests.id });

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/calendar/requests");
  redirect(`/calendar/requests/${created.id}`);
}

export async function deleteRequestAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const request = await loadRequest(session, id);

  if (
    request &&
    canDeleteRequest({ userId: session.user.id, role: session.role }, request)
  ) {
    await getDb().delete(requests).where(eq(requests.id, id));
    revalidatePath("/");
  revalidatePath("/calendar");
    revalidatePath("/calendar/requests");
    redirect("/calendar/requests");
  }

  redirect(request ? `/calendar/requests/${id}` : "/calendar/requests");
}

export async function answerRequestAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const request = await loadRequest(session, id);

  if (
    !request ||
    !canRespondRequest({ userId: session.user.id, role: session.role }, request)
  ) {
    redirect(request ? `/calendar/requests/${id}` : "/calendar/requests");
  }

  const answer = normalizeAnswer(formData.get("answer"));

  if (!answer) {
    redirect(`/calendar/requests/${id}?error=empty`);
  }

  await getDb()
    .update(requests)
    .set({ answer, answeredAt: new Date(), updatedAt: new Date(), authorUnread:true, assigneeUnread:false, revision:sql`${requests.revision}+1` })
    .where(and(eq(requests.id, id),eq(requests.assignedTo,session.user.id)));

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/calendar/requests");
  revalidatePath(`/calendar/requests/${id}`);
  redirect(`/calendar/requests/${id}`);
}

export async function completeRequestAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const request = await loadRequest(session, id);

  if (
    !request ||
    !canRespondRequest({ userId: session.user.id, role: session.role }, request)
  ) {
    redirect(request ? `/calendar/requests/${id}` : "/calendar/requests");
  }

  await getDb()
    .update(requests)
    .set({ status: "DONE", updatedAt: new Date(), authorUnread:true,assigneeUnread:false,revision:sql`${requests.revision}+1` })
    .where(and(eq(requests.id, id),eq(requests.assignedTo,session.user.id),eq(requests.status,"PENDING")));

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/calendar/requests");
  revalidatePath(`/calendar/requests/${id}`);
  redirect("/calendar/requests?view=all");
}

export async function reopenRequestAction(formData:FormData){
 const session=await requireSession(),id=String(formData.get("id")??"");
 const request=await loadRequest(session,id);
 if(!request||request.assignedTo!==session.user.id)return;
 await getDb().update(requests).set({status:"PENDING",authorUnread:true,assigneeUnread:false,revision:sql`${requests.revision}+1`,updatedAt:new Date()}).where(and(eq(requests.id,id),eq(requests.assignedTo,session.user.id),eq(requests.status,"DONE")));
 revalidatePath("/");revalidatePath("/calendar");revalidatePath("/calendar/requests");revalidatePath(`/calendar/requests/${id}`);
}
export async function markRequestReadAction(id:string,revision:number) {
 const session=await requireSession();
 if(!session.campaign||!isWorldId(id)||!Number.isInteger(revision)||revision<0)return;
 const db=getDb(),scope=and(eq(requests.id,id),eq(requests.campaignId,session.campaign.id),eq(requests.revision,revision));
 const [a,b]=await Promise.all([
 db.update(requests).set({assigneeUnread:false}).where(and(scope,eq(requests.assignedTo,session.user.id),eq(requests.assigneeUnread,true))).returning({id:requests.id}),
 db.update(requests).set({authorUnread:false}).where(and(scope,eq(requests.createdBy,session.user.id),eq(requests.authorUnread,true))).returning({id:requests.id})
 ]);
 if(a.length||b.length){revalidatePath("/");revalidatePath("/calendar");revalidatePath("/calendar/requests");revalidatePath(`/calendar/requests/${id}`);}
}
