import Link from "@/components/navigation-progress";
import {and,desc,eq,lte,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {characters as c,meetings,notes,noteFavorites,worldArticles,requests as r} from "@/db/schema";
import {formatMeetingDate,todayIsoDate} from "@/lib/calendar";
import {visibleNotesFilter} from "@/lib/notes";
import {worldVisibilityFilter,WORLD_TYPE_LABEL} from "@/lib/world";
import {requireSession} from "@/lib/auth";
import {mediaUrl} from "@/lib/media-url";
import {playColumns} from "@/lib/play-read";
import {PlayPanel} from "@/components/character/play-panel";
import {Mail,CalendarDays,Star,Globe} from "lucide-react";
import {Receipt} from "@/components/calendar/receipt";

export const metadata={title:"Моя игра"};
export default async function Dashboard({searchParams}:{searchParams:Promise<{saved?:string}>}){
  const {campaign,user,role}=await requireSession();
  if(!campaign)return <p>Кампания не найдена.</p>;
  const viewer={userId:user.id,role},db=getDb(),id=campaign.id;
  const [roster,[last],inbox,favorites,recent]=await Promise.all([
    db.select({...playColumns,name:c.name,race:c.race,charClass:c.charClass,active:c.isActive,portrait:sql<boolean>`${c.portraitUrl}<>''`})
      .from(c).where(and(eq(c.campaignId,id),eq(c.ownerId,user.id),eq(c.kind,"PC"))).orderBy(desc(c.isActive),desc(c.updatedAt)).limit(1),
    db.select({id:meetings.id,date:meetings.meetingDate}).from(meetings)
      .where(and(eq(meetings.campaignId,id),lte(meetings.meetingDate,todayIsoDate()))).orderBy(desc(meetings.meetingDate),desc(meetings.createdAt)).limit(1),
    db.select({id:r.id,title:r.title,reopened:r.reopened}).from(r).where(and(eq(r.campaignId,id),eq(r.assignedTo,user.id),eq(r.status,"PENDING"),
      sql`(${r.answer}='' or ${r.reopened})`)).orderBy(desc(r.updatedAt)).limit(3),
    db.select({id:notes.id,title:notes.title}).from(noteFavorites).innerJoin(notes,eq(notes.id,noteFavorites.noteId))
      .where(and(eq(noteFavorites.userId,user.id),eq(notes.campaignId,id),visibleNotesFilter(viewer))).orderBy(desc(notes.updatedAt)).limit(5),
    db.select({id:worldArticles.id,title:worldArticles.title,type:worldArticles.type,updated:worldArticles.updatedAt}).from(worldArticles)
      .where(and(eq(worldArticles.campaignId,id),worldVisibilityFilter(viewer))).orderBy(desc(worldArticles.updatedAt),desc(worldArticles.id)).limit(5),
  ]);
  const pc=roster[0];
  return <div className="space-y-4">
    <h1 className="title24 hidden lg:block">Моя игра</h1>
    <Receipt id={(await searchParams).saved} filtered/>
    <div className="dash24">
      {pc?.active&&!pc.draftStep?<PlayPanel key={pc.id} initial={{...pc,portraitUrl:pc.portrait?mediaUrl("characters",pc.id,0,"full"):""}}/>:
        <section className="paper24 pad24 space-y-4 hero24">
          <h2>{pc?"Выберите активного героя":"Добро пожаловать, искатель приключений"}</h2>
          <p>В «Моих героях» можно продолжить черновик, изменить лист или выбрать персонажа для игры.</p>
          <div className="flex flex-wrap gap-2">
            {!pc&&<Link className="btn24 primary24" href="/characters/new">Создать героя</Link>}
            <Link className="btn24" href="/heroes">Мои герои →</Link>
          </div>
        </section>}
      <section id="inbox" className="paper24 pad24 inbox24">
        <div className="heading24"><h2><Mail/>Запросы</h2><Link href="/calendar/requests">Все →</Link></div>
        {inbox.map(v=><Link className="row24" key={v.id} href={`/calendar/requests/${v.id}?from=home`}>
          <div><small>{v.reopened?"Снова в работе":"Ждёт ответа"}</small><p>{v.title}</p></div><b>Ответить</b></Link>)}
        {!inbox.length&&<p>Нет вопросов без ответа.</p>}
        <Link className="touch24" href="/calendar/requests/new">＋ Новый запрос</Link>
      </section>
      <section className="paper24 last24">
        <Link href={last?"/calendar/"+last.id:"/calendar"}><small>Последняя игра</small>
          <h2>{last?formatMeetingDate(last.date):"Встреч ещё нет"}</h2></Link>
        <Link href="/calendar"><CalendarDays size={17}/>Календарь →</Link>
      </section>
      <section className="paper24 pad24 notes24">
        <div className="heading24"><h2><Star/><Link href="/notes?view=favorites">Избранные заметки</Link></h2>
          <Link className="touch24" href="/notes/new">＋ Новая заметка</Link></div>
        {favorites.map(n=><Link className="row24" key={n.id} href={"/notes/"+n.id}>{n.title} <span>→</span></Link>)}
        {!favorites.length&&<Link href="/notes" className="row24">Отметьте важные заметки звездой →</Link>}
      </section>
      <section className="paper24 pad24 world24">
        <div className="heading24"><h2><Globe/>Обновления мира</h2><Link href="/world">Все →</Link></div>
        {recent.map(a=><Link key={a.id} href={"/world/"+a.id} className="row24">
          <div>{a.title}<br/><small>{WORLD_TYPE_LABEL[a.type]} · {a.updated.toLocaleDateString("ru-RU")}</small></div>→</Link>)}
        {!recent.length&&<p>Нет доступных статей.</p>}
      </section>
    </div>
  </div>
}
