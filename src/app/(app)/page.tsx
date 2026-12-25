import Link from "@/components/navigation-progress";
import {readDashboard} from "@/lib/game-pages";
import {formatMeetingDate} from "@/lib/dates";
import {WORLD_TYPE_LABEL} from "@/lib/world-meta";
import {characterThumb} from "@/lib/media-url";
import {PlayPanel} from "@/components/character/play-panel";
import {Mail,CalendarDays,Star,Globe} from "lucide-react";
import {Receipt} from "@/components/calendar/receipt";

export const metadata={title:"Моя игра"};
export default async function Dashboard({searchParams}:{searchParams:Promise<{saved?:string}>}){
  const {campaignId,roster,meetings:[last],replies,inbox,favorites,recent}=await readDashboard();
  if(!campaignId)return <p>Кампания не найдена.</p>;
  const pc=roster[0];
  return <div className="space-y-4">
    <h1 className="title24 hidden lg:block">Моя игра</h1>
    <Receipt id={(await searchParams).saved} filtered/>
    <div className="dash24">
      {pc?.active&&!pc.draftStep?<PlayPanel key={pc.id} mode="dashboard" character={{...pc,portraitUrl:characterThumb(pc.id,pc.portrait)}}/>:
        <section className="paper24 pad24 space-y-4 hero24">
          <h2>{pc?"Выберите основного героя":"Добро пожаловать, искатель приключений"}</h2>
          <p>{pc?"Завершите создание героя и отметьте его основным в разделе «Мои герои».":"Здесь появятся показатели вашего героя и его игровые ресурсы."}</p>
          <div className="flex flex-wrap gap-2">
            {!pc&&<Link className="btn24 primary24" href="/characters/new">Создать героя</Link>}
            <Link className="btn24" href="/heroes">Мои герои</Link>
          </div>
        </section>}
      <section id="inbox" className="paper24 pad24 inbox24">
        <div className="heading24"><h2><Mail/>Запросы</h2><Link href="/calendar/requests">Все →</Link></div>
        {!!replies.length&&<div className="newAnswers25">
          <h3>Новые ответы и изменения</h3>
          {replies.slice(0,3).map(v=><Link prefetch={false} key={v.id} className="row24" href={`/calendar/requests/${v.id}?from=home`}>
            <div><small>{v.author} · {v.reopened?"Снова в работе":v.status==="DONE"?"Решено":"Ответ"}</small>
            <p><strong>{v.title}</strong></p>{v.answer&&<p className="reply25">{v.answer}</p>}</div></Link>)}
        </div>}
        {!!inbox.length&&<h3>Ждут моего ответа</h3>}
        {inbox.map(v=><Link prefetch={false} className="row24" key={v.id} href={`/calendar/requests/${v.id}?from=home`}>
          <div><small>{v.reopened?"Снова в работе":"Ждёт ответа"}</small><p>{v.title}</p></div><b>Ответить</b></Link>)}
        {!inbox.length&&!replies.length&&<p>Нет вопросов без ответа.</p>}
        <Link className="touch24" href="/calendar/requests?view=unread">Все непрочитанные →</Link>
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
          <div>{a.title}<br/><small>{WORLD_TYPE_LABEL[a.type]} · {new Date(a.updated).toLocaleDateString("ru-RU")}</small></div>→</Link>)}
        {!recent.length&&<p>Нет доступных статей.</p>}
      </section>
    </div>
  </div>
}
