import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { and,desc,eq } from "drizzle-orm";
import { getDb } from "@/db";
import { characters,meetings,notes,noteFavorites,worldArticles } from "@/db/schema";
import { requestCounts,formatMeetingDate } from "@/lib/calendar";
import { visibleNotesFilter } from "@/lib/notes";
import { worldVisibilityFilter, WORLD_TYPE_LABEL } from "@/lib/world";
import { UserRound, Mail, CalendarDays, Star, ChevronRight } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { APP_NAME, SECTIONS } from "@/lib/sections";
import { CampaignEmblem, FolioMark } from "@/components/folio";

export const metadata: Metadata = { title: { absolute: APP_NAME } };

export default async function DashboardPage() {
  const session=await requireSession();
  const {role}=session;
  const viewer={userId:session.user.id,role};
  const campaign=session.campaign?.id;
  const db=campaign?getDb():null;
  const [active,last,counts,favorites,recent]=db&&campaign?await Promise.all([
    db.select({id:characters.id,name:characters.name,hpCurrent:characters.hpCurrent,hpMax:characters.hpMax}).from(characters).where(and(eq(characters.campaignId,campaign),eq(characters.ownerId,session.user.id),eq(characters.kind,"PC"),eq(characters.isActive,true))).limit(1),
    db.select({id:meetings.id,date:meetings.meetingDate}).from(meetings).where(eq(meetings.campaignId,campaign)).orderBy(desc(meetings.meetingDate),desc(meetings.createdAt)).limit(1),
    requestCounts(campaign,session.user.id),
    db.select({id:notes.id,title:notes.title}).from(noteFavorites).innerJoin(notes,eq(notes.id,noteFavorites.noteId)).where(and(eq(noteFavorites.userId,session.user.id),eq(notes.campaignId,campaign),visibleNotesFilter(viewer))).orderBy(desc(notes.updatedAt)).limit(5),
    db.select({id:worldArticles.id,title:worldArticles.title,type:worldArticles.type,updated:worldArticles.updatedAt}).from(worldArticles).where(and(eq(worldArticles.campaignId,campaign),worldVisibilityFilter(viewer))).orderBy(desc(worldArticles.updatedAt),desc(worldArticles.id)).limit(5)
  ]):[[],[],{active:0,unread:0},[],[]] as const;
  const pc=active[0],meeting=last[0];
  const quick=[
    {title:"Мой персонаж",href:pc?`/characters/${pc.id}`:"/characters?mine=1",detail:pc?`${pc.name} · HP ${pc.hpCurrent}/${pc.hpMax}`:"Выберите активного персонажа",icon:UserRound},
    {title:"Запросы",href:counts.unread?"/calendar/requests?view=unread":"/calendar/requests",detail:`Активных: ${counts.active} · новых: ${counts.unread}`,icon:Mail},
    {title:"Последняя игра",href:meeting?`/calendar/${meeting.id}`:"/calendar",detail:meeting?formatMeetingDate(meeting.date):"Встреч пока нет",icon:CalendarDays},
    {title:"Избранные заметки",href:"/notes?view=favorites",detail:favorites.length?"Открыть архив избранного":"Добавьте важные заметки",icon:Star}
  ];
  const sections = SECTIONS.filter((section) => !section.dmOnly || role === "DM");

  return (
    <div className="space-y-8">
      <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel px-5 py-8 text-center sm:px-8 sm:py-12">
        <CampaignEmblem className="mx-auto size-28 text-accent sm:size-32" />
        <h1 className="mx-auto mt-3 max-w-3xl break-words font-serif text-4xl font-semibold leading-[1.05] text-ink sm:text-6xl">
          {APP_NAME}
        </h1>
        <div aria-hidden="true" className="mx-auto my-5 flex max-w-64 items-center justify-center gap-3 text-accent">
          <span className="h-px flex-1 bg-line" />
          <FolioMark kind="star" className="size-6" />
          <span className="h-px flex-1 bg-line" />
        </div>
        <p className="text-sm text-muted">
          Добро пожаловать, искатель приключений
        </p>
      </section>

      {campaign&&<><section>
        <h2 className="folio-section-title mb-3 font-serif text-2xl font-semibold">Быстрый доступ</h2>
        <div className="grid gap-3 sm:grid-cols-2">{quick.map(q=><Link key={q.title} href={q.href} className="folio-frame folio-paper-shadow flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-panel p-4 hover:border-accent/60"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><q.icon className="size-5"/></span><span className="min-w-0 flex-1"><span className="block font-serif text-lg font-semibold">{q.title}</span><span className="block break-words text-xs text-muted">{q.detail}</span></span><ChevronRight className="size-4 shrink-0 text-muted"/></Link>)}</div>
        {!!favorites.length&&<div className="mt-3 rounded-xl border border-line bg-panel p-3"><h3 className="mb-1 text-xs font-medium uppercase text-muted">Избранное</h3><div className="flex flex-wrap gap-2">{favorites.map(n=><Link key={n.id} href={`/notes/${n.id}`} className="rounded-lg border border-line px-3 py-2 text-sm text-accent break-words">{n.title}</Link>)}</div></div>}
      </section>
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="folio-section-title min-w-0 flex-1 font-serif text-2xl font-semibold">Последние обновления мира</h2><Link href="/world" className="shrink-0 text-sm text-accent">Все статьи</Link></div>
        <div className="folio-frame rounded-2xl border border-line bg-panel p-3">{recent.length?recent.map(a=><Link prefetch={false} key={a.id} href={`/world/${a.id}`} className="flex items-center gap-3 border-b border-line px-2 py-3 last:border-b-0 hover:text-accent"><FolioMark kind="star" className="size-5 shrink-0 text-accent"/><span className="min-w-0 flex-1"><span className="block break-words font-serif text-lg font-semibold">{a.title}</span><span className="text-xs text-muted">{WORLD_TYPE_LABEL[a.type]} · {a.updated.toLocaleDateString("ru-RU")}</span></span><ChevronRight className="size-4 shrink-0 text-muted"/></Link>):<p className="p-3 text-sm text-muted">Нет доступных статей. <Link className="text-accent" href="/world/new">Создать статью</Link></p>}</div>
      </section></>}
      <section>
        <h2 className="folio-section-title mb-4 font-serif text-2xl font-semibold uppercase tracking-wider text-ink">Оглавление</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="folio-frame folio-paper-shadow group flex items-start gap-4 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/60 hover:bg-panel-2 sm:p-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft text-accent">
                <FolioMark kind={section.ornament} className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Глава {section.chapter}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-serif text-xl font-semibold leading-tight tracking-wide">{section.label}</span>
                  {section.status === "soon" ? (
                    <span className="rounded-sm border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted">
                      Скоро
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 block text-sm text-muted">{section.description}</span>
              </span>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted transition group-hover:text-accent" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
