import { and, asc, eq, ilike, sql } from "drizzle-orm";
import {getDb} from "@/db";
import {characters as c,users} from "@/db/schema";
import {requireSession} from "@/lib/auth";
import {cardName,cardColumns,published} from "@/lib/card";
import {mediaUrl} from "@/lib/media-url";
import {pageNumber,PAGE_SIZE} from "@/lib/pagination";
import {FilterForm,FilterButton} from "@/components/filter-form";
import {Pagination} from "@/components/pagination";
import Link from "@/components/navigation-progress";
import {CampaignEmblem} from "@/components/folio";
import { Sparkles, Shield, Music, Swords, BowArrow, Feather } from "lucide-react";
import {redirect} from "next/navigation";

export const metadata={title:"Персонажи"};
function classMark(label:string){
  const name=label.toLowerCase();
  if(name.includes("бард"))return Music;
  if(/маг|колдун|волшеб|чарод|друид/.test(name))return Sparkles;
  if(/следоп|лучник/.test(name))return BowArrow;
  if(/воин|варвар/.test(name))return Swords;
  return label?Shield:Feather;
}
export default async function Catalog({searchParams}:{searchParams:Promise<{q?:string;tab?:string;page?:string;mine?:string}>}){
  const {campaign}=await requireSession();
  if(!campaign)return <p>Кампания не найдена.</p>;
  const params=await searchParams;
  if(params.mine==="1")redirect("/heroes");
  const npc=params.tab==="npc",page=pageNumber(params.page);
  const q=typeof params.q==="string"?params.q.trim().slice(0,80):"";
  const tab=npc?"npc":"pc";
  const query=(target:string)=>"/characters?"+new URLSearchParams({tab:target,q});
  const scope=and(eq(c.campaignId,campaign.id),published());
  const db=getDb();
  const [[counts],rows]=await Promise.all([
    db.select({pc:sql<number>`count(*) filter(where ${c.kind}='PC')::int`,npc:sql<number>`count(*) filter(where ${c.kind}='NPC')::int`}).from(c).where(scope),
    db.select({...cardColumns,publicBio:sql<string>`left(${c.publicBio},150)`,owner:users.displayName}).from(c)
      .innerJoin(users,eq(users.id,c.ownerId)).where(and(scope,eq(c.kind,npc?"NPC":"PC"),
        q?ilike(cardName,"%"+q.replace(/[\\%_]/g,"\\$&")+"%"):undefined))
      .orderBy(asc(cardName),asc(c.id)).limit(PAGE_SIZE+1).offset((page-1)*PAGE_SIZE)
  ]);
  return <div className="space-y-5">
    <h1 className="title24 hidden lg:block">Персонажи</h1>
    <div className="toolbar24">
      <nav className="tabs24"><Link aria-current={!npc?"page":undefined} href={query("pc")}>Герои группы · {counts.pc}</Link>
        <Link aria-current={npc?"page":undefined} href={query("npc")}>NPC · {counts.npc}</Link></nav>
      <FilterForm action="/characters" className="flex gap-2 min-w-0">
        <input type="hidden" name="tab" value={tab}/><input className="field24 min-w-0 flex-1" key={q} type="search" maxLength={80} aria-label="Поиск по имени" name="q" placeholder="Поиск по имени" defaultValue={q}/>
        <FilterButton className="btn24">Найти</FilterButton>
      </FilterForm>
    </div>
    {!rows.length&&<p>{q?"По этому имени никого нет.":npc?"Пока нет открытых NPC.":"Участники ещё не открыли своих героев."} {q&&<Link className="underline" href={"/characters?tab="+tab}>Сбросить поиск</Link>}</p>}
    <div className="catalog24">{rows.slice(0,PAGE_SIZE).map((row,i)=>{
      const Mark=classMark(row.charClass);
      return <Link key={row.id} href={`/characters/${row.id}?tab=${tab}&page=${page}&q=${encodeURIComponent(q)}`} className="paper24 card24" id={"card-"+row.id}>
        <div className="image24">{row.portrait?<img loading={i<3?"eager":"lazy"} alt="" src={mediaUrl("characters",row.id,0,"thumb",row.updatedAt)}/>:<><CampaignEmblem compact className="size-24"/><span>{row.name[0]}</span></>}</div>
        <div className="seal24"><Mark size={18}/></div>
        <h2>{row.name}</h2><small>{[row.race,row.charClass,row.level&&row.level+" ур."].filter(Boolean).join(" · ")}</small>
        <p className="line-clamp-3">{row.publicBio}</p>
        <footer><span>{row.owner}</span>Открыть →</footer>
      </Link>
    })}</div>
    <Pagination path="/characters" filters={{tab,q}} page={page} hasNext={rows.length>PAGE_SIZE}/>
  </div>
}
