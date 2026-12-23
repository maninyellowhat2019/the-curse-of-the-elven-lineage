import { cardName } from "@/lib/card";
import {and,eq,or,asc} from "drizzle-orm";
import {getDb} from "@/db";
import {characters,items,worldArticles,meetingWorldLinks,meetingCharacterLinks,meetingItemLinks,type Role} from "@/db/schema";
import {worldVisibilityFilter} from "@/lib/world";
type Viewer={userId:string;role:Role};
export function visibleNpc(campaignId:string,viewer:Viewer){
 return and(eq(characters.campaignId,campaignId),eq(characters.kind,"NPC"),or(eq(characters.isHidden,false),eq(characters.ownerId,viewer.userId)));
}
export async function loadMeetingLinks(campaignId:string,viewer:Viewer,meetingId:string){
 const db=getDb();
 const [articles,npcs,things,articleOptions,npcOptions,itemOptions]=await Promise.all([
 db.select({id:worldArticles.id,label:worldArticles.title}).from(meetingWorldLinks).innerJoin(worldArticles,eq(worldArticles.id,meetingWorldLinks.articleId)).where(and(eq(meetingWorldLinks.meetingId,meetingId),eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))).orderBy(asc(worldArticles.title)),
 db.select({id:characters.id,label:cardName}).from(meetingCharacterLinks).innerJoin(characters,eq(characters.id,meetingCharacterLinks.characterId)).where(and(eq(meetingCharacterLinks.meetingId,meetingId),visibleNpc(campaignId,viewer))).orderBy(asc(cardName)),
 db.select({id:items.id,label:items.name}).from(meetingItemLinks).innerJoin(items,eq(items.id,meetingItemLinks.itemId)).where(and(eq(meetingItemLinks.meetingId,meetingId),eq(items.campaignId,campaignId))).orderBy(asc(items.name)),
 db.select({id:worldArticles.id,label:worldArticles.title}).from(worldArticles).where(and(eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))).orderBy(asc(worldArticles.title)),
 db.select({id:characters.id,label:cardName}).from(characters).where(visibleNpc(campaignId,viewer)).orderBy(asc(cardName)),
 db.select({id:items.id,label:items.name}).from(items).where(eq(items.campaignId,campaignId)).orderBy(asc(items.name))
 ]);
 return [{kind:"world",title:"Статьи мира",href:"/world/",rows:articles,options:articleOptions},{kind:"npc",title:"Встреченные NPC",href:"/characters/",rows:npcs,options:npcOptions},{kind:"item",title:"Найденные предметы",href:"/items/",rows:things,options:itemOptions}];
}
export type MeetingLinkGroups=Awaited<ReturnType<typeof loadMeetingLinks>>;
