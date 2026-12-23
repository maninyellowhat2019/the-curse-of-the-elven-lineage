import { Thumbnail } from "@/components/thumbnail";
import Link,{ActionProgress} from "@/components/navigation-progress";
import { PendingButton } from "@/components/pending-button";
import { and,eq,desc,asc,sql } from "drizzle-orm";
import {getDb} from "@/db";
import {characters as c} from "@/db/schema";
import {requireSession} from "@/lib/auth";
import {duplicateCharacterAction,setActiveCharacterAction} from "@/lib/actions/characters";
import {mediaUrl} from "@/lib/media-url";
import {MAX_PC_PER_PLAYER} from "@/lib/character-input";

export const metadata={title:"Мои герои"};
export default async function Heroes({searchParams}:{searchParams:Promise<{error?:string}>}){
  const {user,campaign,role}=await requireSession();
  if(!campaign)return <p>Кампания не найдена.</p>;
  const {error}=await searchParams;
  const rows=await getDb().select({id:c.id,name:c.name,kind:c.kind,active:c.isActive,hidden:c.isHidden,step:c.draftStep,
    updated:c.updatedAt,photo:sql<boolean>`${c.portraitUrl}<>''`}).from(c)
    .where(and(eq(c.ownerId,user.id),eq(c.campaignId,campaign.id))).orderBy(desc(c.isActive),asc(c.name));
  const n=rows.filter(v=>v.kind==="PC").length;
  return <div className="space-y-4">
    <Link href="/">← Моя игра</Link>
    <h1 className="title24">Мои герои</h1>
    <p>Личные персонажи вместе с черновиками · {n} из {MAX_PC_PER_PLAYER}</p>
    <div className="flex flex-wrap gap-2">
      {n<MAX_PC_PER_PLAYER&&<Link href="/characters/new" className="btn24 primary24">Создать героя</Link>}
      {role==="DM"&&<Link href="/characters/new?kind=npc" className="btn24">Создать NPC</Link>}
    </div>
    {error&&<p className="err24" role="alert">{error==="duplicate"?"Не удалось скопировать. Проверьте лимит героев.":"Лист уже изменился. Откройте его заново."}</p>}
    {rows.map(v=><article className="paper24 p-4 flex flex-wrap items-center gap-3" key={v.id}>
      {v.photo&&<Thumbnail className="size-16 rounded-lg object-cover" alt="" src={mediaUrl("characters",v.id,0,"thumb",v.updated)}/>}
      <div className="flex-1 min-w-36"><h2>{v.name}</h2><small>{v.kind==="NPC"?"NPC · ":v.active?"Активный · ":""}{v.step?"Черновик · шаг "+v.step:v.hidden?"Скрыт":"Виден группе"}</small></div>
      <div className="flex flex-wrap gap-2">
        {!v.step&&v.kind==="PC"&&<form action={setActiveCharacterAction}><ActionProgress/><input name="id" type="hidden" value={v.id}/><PendingButton className="btn24 primary24">{v.active?"К игре":"Сделать активным"}</PendingButton></form>}
        {!v.step&&<Link href={"/game/"+v.id} className="btn24">Игровой лист</Link>}
        <Link href={`/characters/${v.id}/edit`} className="btn24">{v.step?"Продолжить":"Изменить"}</Link>
        {!v.step&&<Link href={`/characters/${v.id}/edit?step=4`} className="btn24">Доступ</Link>}
        {(v.kind==="NPC"||n<MAX_PC_PER_PLAYER)&&<form action={duplicateCharacterAction}><ActionProgress/><input type="hidden" name="id" value={v.id}/><PendingButton className="btn24">Копировать</PendingButton></form>}
      </div>
    </article>)}
  </div>
}
