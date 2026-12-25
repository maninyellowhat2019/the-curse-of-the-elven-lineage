import {GroupSheet} from "@/components/character/character-sheet";
import {pick,sharedKeys,forGroup,type Shared} from "@/lib/sheet";
import Link from "@/components/navigation-progress";
import {and,eq,desc,asc,or,sql} from "drizzle-orm";
import {notFound} from "next/navigation";
import {requireSession} from "@/lib/auth";
import {getDb} from "@/db";
import {characters as c,worldArticles as a,worldCharacterLinks as w,meetings as m,meetingCharacterLinks as l} from "@/db/schema";
import {cardColumns,published} from "@/lib/card";
import {isWorldId,worldVisibilityFilter} from "@/lib/world";
import {mediaUrl} from "@/lib/media-url";
import {pageNumber,pageHref} from "@/lib/pagination";
import {formatMeetingDate} from "@/lib/dates";

export const metadata={title:"Портрет персонажа"};
export default async function Profile({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{q?:string;page?:string}>}){
  const {campaign,user,role}=await requireSession(),{id}=await params;
  if(!campaign||!isWorldId(id))notFound();
  const db=getDb();
  const [row]=await db.select({...cardColumns,preview:c.isHidden,shareSheet:c.shareSheet}).from(c).where(and(eq(c.id,id),eq(c.campaignId,campaign.id),or(published(),eq(c.ownerId,user.id))));
  if(!row)notFound();
  const [articles,meetings,sheet]=await Promise.all([
    db.select({id:a.id,title:a.title}).from(w).innerJoin(a,eq(a.id,w.articleId)).where(and(eq(w.characterId,id),eq(a.campaignId,campaign.id),worldVisibilityFilter({role,userId:user.id}))).orderBy(asc(a.title)),
    db.select({id:m.id,date:m.meetingDate}).from(l).innerJoin(m,eq(l.meetingId,m.id)).where(and(eq(l.characterId,id),eq(m.campaignId,campaign.id))).orderBy(desc(m.meetingDate)),
    row.shareSheet&&!row.preview?db.select({...pick(c,sharedKeys),
      spells:sql<Shared["spells"]>`case when ${c.usesMagic} then ${c.spells} else '[]'::jsonb end`,
      spellAbility:sql<Shared["spellAbility"]>`case when ${c.usesMagic} then ${c.spellAbility} else 'none' end`,
      spellDcOverride:sql<number|null>`case when ${c.usesMagic} then ${c.spellDcOverride} end`,
      spellAttackOverride:sql<number|null>`case when ${c.usesMagic} then ${c.spellAttackOverride} end`,
      mana:sql<number>`case when ${c.usesMagic} then ${c.mana} else 0 end`,
      manaMax:sql<number>`case when ${c.usesMagic} then ${c.manaMax} else 0 end`,
      concentration:sql<string>`case when ${c.usesMagic} then ${c.concentration} else '' end`
    }).from(c)
      .where(and(eq(c.id,id),eq(c.campaignId,campaign.id),published(),eq(c.shareSheet,true))).then(([v])=>v):null
  ]);
  const {q,page}=await searchParams;
  const back=pageHref("/characters",{tab:row.kind.toLowerCase(),q:typeof q==="string"?q.slice(0,80):""},pageNumber(page));
  return <div className="space-y-4">
    <Link href={back+"#card-"+row.id}>← Персонажи</Link>
    {row.preview&&<p>Предпросмотр · карточку видите только вы</p>}
    <article className="paper24 profile24">
      {row.portrait&&<img alt={row.name} src={mediaUrl("characters",id,0,"full",row.updatedAt)}/>}
      <div className="space-y-4">
        <h1>{row.name}</h1>
        <p>{[row.race,row.charClass,row.level&&row.level+" ур."].filter(Boolean).join(" · ")}</p>
        {row.publicBio&&<><h2>{row.kind==="NPC"?"Что знает группа":"Биография"}</h2><p className="whitespace-pre-wrap">{row.publicBio}</p></>}
        {articles.map(v=><Link className="row24" key={v.id} href={"/world/"+v.id}>{v.title} →</Link>)}
        {meetings.map(v=><Link className="row24" key={v.id} href={"/calendar/"+v.id}>Встреча · {formatMeetingDate(v.date)} →</Link>)}
      </div>
    </article>
    {sheet&&<GroupSheet c={forGroup(sheet)}/>}
  </div>
}
