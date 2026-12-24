import { cardName } from "@/lib/card";
import { and, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  characters, items, worldArticles, meetingWorldLinks, meetingCharacterLinks, meetingItemLinks, type Role,
} from "@/db/schema";
import { worldVisibilityFilter } from "@/lib/world";
import { timedRead } from "@/lib/performance";

type Viewer = {userId:string; role:Role};
export function visibleNpc(campaignId:string, viewer:Viewer) {
  return and(eq(characters.campaignId,campaignId),eq(characters.kind,"NPC"),
    or(eq(characters.isHidden,false),eq(characters.ownerId,viewer.userId)));
}
type Kind = "world" | "npc" | "item";
type Option = {id:string; label:string};
type Group = {kind:Kind; title:string; href:string; rows:Option[]; options:Option[]};

export async function loadMeetingLinks(campaignId:string, viewer:Viewer, meetingId:string) {
  // Composite primary keys guarantee at most one matching link per target.
  // UNION ALL keeps independent collections separate. No cross product.
  const result = await timedRead("meeting.links", getDb().execute<Option & {kind:Kind; linked:boolean}>(sql`
    select 'world' as kind, ${worldArticles.id} as id, ${worldArticles.title} as label,
      ${meetingWorldLinks.meetingId} is not null as linked
    from ${worldArticles}
    left join ${meetingWorldLinks} on ${meetingWorldLinks.articleId} = ${worldArticles.id}
      and ${meetingWorldLinks.meetingId} = ${meetingId}
    where ${and(eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))}
    union all
    select 'npc', ${characters.id}, ${cardName}, ${meetingCharacterLinks.meetingId} is not null
    from ${characters}
    left join ${meetingCharacterLinks} on ${meetingCharacterLinks.characterId} = ${characters.id}
      and ${meetingCharacterLinks.meetingId} = ${meetingId}
    where ${visibleNpc(campaignId,viewer)}
    union all
    select 'item', ${items.id}, ${items.name}, ${meetingItemLinks.meetingId} is not null
    from ${items}
    left join ${meetingItemLinks} on ${meetingItemLinks.itemId} = ${items.id}
      and ${meetingItemLinks.meetingId} = ${meetingId}
    where ${eq(items.campaignId,campaignId)}
    order by kind, label, id
  `));
  const groups:Record<Kind, Group> = {
    world:{kind:"world",title:"Статьи мира",href:"/world/",rows:[],options:[]},
    npc:{kind:"npc",title:"Встреченные NPC",href:"/characters/",rows:[],options:[]},
    item:{kind:"item",title:"Найденные предметы",href:"/items/",rows:[],options:[]},
  };
  for (const {kind,id,label,linked} of result) {
    groups[kind][linked ? "rows" : "options"].push({id,label});
  }
  return Object.values(groups);
}
export type MeetingLinkGroups=Awaited<ReturnType<typeof loadMeetingLinks>>;
