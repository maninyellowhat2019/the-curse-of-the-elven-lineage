import {notFound,redirect} from "next/navigation";
import {getTableColumns,sql} from "drizzle-orm";
import {characters as c} from "@/db/schema";
import {getDb} from "@/db";
import {isWorldId} from "@/lib/world-meta";
import {requireSession} from "@/lib/auth";
import {ownCharacter} from "@/lib/play-read";
import {mediaUrl} from "@/lib/media-url";
import {PlayPanel} from "@/components/character/play-panel";
import Link from "@/components/navigation-progress";
export const metadata={title:"Игровой лист"};
export default async function Game({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{tab?:string;profile?:string}>}){
  const {campaign,user}=await requireSession();
  const {id}=await params;
  if(!campaign||!isWorldId(id))notFound();
  const [ch]=await getDb().select({...getTableColumns(c),portraitUrl:sql<string>`case when ${c.portraitUrl}<>'' then 'present' else '' end`})
    .from(c).where(ownCharacter(campaign.id,user.id,id));
  if(!ch)notFound();
  if(ch.draftStep)redirect(`/characters/${id}/edit`);
  const {tab,profile}=await searchParams;
  const hero={...ch,portraitUrl:ch.portraitUrl?mediaUrl("characters",id,0,"full",ch.updatedAt):"",spellSlots:{},spellSlotsUsed:{}};
  return <div className="space-y-4">
    <Link href="/heroes" className="touch24 w-fit">← Мои герои</Link>
    <PlayPanel key={id+String(profile==="1")} initial={hero} sheet={hero} resources={tab==="resources"} profile={profile==="1"}/>
  </div>
}
