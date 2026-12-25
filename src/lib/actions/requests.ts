"use server";

import { databaseFailure } from "@/lib/safe-error";

import {returnPath} from "@/lib/request-route";
import { REQUEST_ANSWER_LIMIT } from "@/lib/request-input";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { meetings, memberships, requests } from "@/db/schema";
import { canDeleteRequest } from "@/lib/calendar";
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
  try {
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

    revalidatePath("/","layout");
    revalidatePath("/calendar");
    revalidatePath("/calendar/requests");
    redirect(`/calendar/requests/${created.id}`);
  } catch (error) {
    return databaseFailure("createRequestAction", error);
  }
}

export async function deleteRequestAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    const request = await loadRequest(session, id);

    if (
      request &&
      canDeleteRequest({ userId: session.user.id, role: session.role }, request)
    ) {
      await getDb().delete(requests).where(eq(requests.id, id));
      revalidatePath("/","layout");
    revalidatePath("/calendar");
      revalidatePath("/calendar/requests");
      redirect("/calendar/requests");
    }

    redirect(request ? `/calendar/requests/${id}` : "/calendar/requests");
  } catch (error) {
    throw new Error(databaseFailure("deleteRequestAction", error).error);
  }
}

export async function respondAction(_prev:RequestActionState,data:FormData):Promise<RequestActionState>{
  try {
    const session=await requireSession();
    const id=String(data.get("id")), op=data.get("op");
    let row;
    try {row=await loadRequest(session,id)}catch{return {error:"Не удалось открыть запрос. Текст остался в форме."}}
    if(!row||!session.campaign||row.assignedTo!==session.user.id) return {error:"Ответить может только адресат."};
    const reopen=op==="reopen", done=op==="resolve";
    const conflict={error:"Запрос уже изменился. Текст сохранён в форме. Скопируйте его перед обновлением страницы."};
    if((!reopen&&!done&&op!=="answer")||reopen!==(row.status==="DONE")||String(row.revision)!==data.get("revision"))return conflict;
    const answer=normalizeAnswer(data.get("answer"));
    if(!reopen&&(!answer||String(data.get("answer")).length>REQUEST_ANSWER_LIMIT))return {error:"Укажите ответ до 5 000 символов."};
    try{
      const [saved]=await getDb().update(requests).set({
        status:done?"DONE":"PENDING",reopened:reopen,
        ...(!reopen&&answer!==row.answer?{answer,answeredAt:new Date()}:{}),
        authorUnread:true,assigneeUnread:false,updatedAt:new Date(),revision:row.revision+1
      }).where(and(eq(requests.id,id),eq(requests.campaignId,session.campaign.id),
        eq(requests.assignedTo,session.user.id),eq(requests.revision,row.revision),eq(requests.status,row.status)))
        .returning({id:requests.id});
      if(!saved)return conflict;
    }catch{return {error:"Не удалось сохранить ответ. Проверьте соединение и повторите."}}
    revalidatePath("/","layout");
    const back=returnPath(data.get("from"),data.get("page"),row.meetingId);
    redirect(back+(back.includes("?")?"&":"?")+"saved="+id);
  } catch (error) {
    return databaseFailure("respondAction", error);
  }
}
export async function markRequestReadAction(id:string,revision:number) {
  try {
   const session=await requireSession();
   if(!session.campaign||!isWorldId(id)||!Number.isInteger(revision)||revision<0)return;
   const db=getDb(),scope=and(eq(requests.id,id),eq(requests.campaignId,session.campaign.id),eq(requests.revision,revision));
   const assigned = eq(requests.assignedTo,session.user.id);
   const author = eq(requests.createdBy,session.user.id);
   const [changed] = await db.update(requests).set({
     assigneeUnread:sql`case when ${assigned} then false else ${requests.assigneeUnread} end`,
     authorUnread:sql`case when ${author} then false else ${requests.authorUnread} end`,
   }).where(and(scope,or(and(assigned,eq(requests.assigneeUnread,true)),
      and(author,eq(requests.authorUnread,true))))).returning({id:requests.id});
   if(changed){revalidatePath("/","layout");revalidatePath("/calendar");revalidatePath("/calendar/requests");revalidatePath(`/calendar/requests/${id}`);}
  } catch (error) {
    throw new Error(databaseFailure("markRequestReadAction", error).error);
  }
}
