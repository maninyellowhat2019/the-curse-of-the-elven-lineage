import { and, asc, desc, eq, sql } from "drizzle-orm";
import { PrimaryHero } from "@/components/character/primary-hero";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import Link, { ActionProgress } from "@/components/navigation-progress";
import { Thumbnail } from "@/components/thumbnail";
import { getDb } from "@/db";
import { characters as c } from "@/db/schema";
import { deleteCharacterAction } from "@/lib/actions/characters";
import { requireSession } from "@/lib/auth";
import { MAX_PC_PER_PLAYER } from "@/lib/character-input";
import { mediaUrl } from "@/lib/media-url";

export const metadata = { title: "Мои герои" };

export default async function Heroes({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user, campaign, role } = await requireSession();
  if (!campaign) return <p>Кампания не найдена.</p>;
  const { error } = await searchParams;
  const rows = await getDb().select({
    id: c.id, name: c.name, kind: c.kind, active: c.isActive, hidden: c.isHidden, shared:c.shareSheet,
    step: c.draftStep, revision: c.revision, updated: c.updatedAt, photo: sql<boolean>`${c.portraitUrl}<>''`,
  }).from(c).where(and(eq(c.ownerId, user.id), eq(c.campaignId, campaign.id)))
    .orderBy(desc(c.isActive), asc(c.name), asc(c.id));
  const heroCount = rows.filter(v => v.kind === "PC").length;
  const npcCount = rows.length - heroCount;

  return <div className="space-y-4">
    <h1 className="title24 hidden lg:block">Мои герои</h1>
    <div className="flex flex-wrap items-center gap-2">
      <div className="mr-auto">
        <p className="font-medium">Личные герои · {heroCount} из {MAX_PC_PER_PLAYER}</p>
        <p className="text-sm text-muted">Черновики героев входят в лимит.</p>
        {(role === "DM" || npcCount > 0) && (
          <p className="mt-1 text-sm"><strong>NPC · {npcCount}</strong> — не входят в лимит героев.</p>
        )}
      </div>
      {heroCount < MAX_PC_PER_PLAYER && <Link href="/characters/new" className="btn24 primary24">Создать героя</Link>}
      {role === "DM" && <Link href="/characters/new?kind=npc" className="btn24">Создать NPC</Link>}
    </div>
    {heroCount > 0 && <p className="text-sm">Основной герой появится в «Моей игре» на всех ваших устройствах.</p>}
    {error && <p className="err24" role="alert">Персонаж уже изменён или удалён. Проверьте список перед повторной попыткой.</p>}
    {rows.map(v => (
      <article className="paper24 roster24" key={v.id}>
        <div className="flex items-center gap-3 min-w-0">
          {v.photo && <Thumbnail className="size-16 shrink-0 rounded-lg object-cover" alt="" src={mediaUrl("characters",v.id,0,"thumb",v.updated)}/>}
          <div className="min-w-0">
            <h2>{v.name}</h2>
            <small>{v.kind === "NPC" && "NPC · "}{v.step ? "Черновик · шаг "+v.step : v.hidden ? "Скрыт от группы" : v.shared?"Группе открыт лист":"Группе открыта карточка"}</small>
          </div>
        </div>
        {!v.step && v.kind === "PC" && <PrimaryHero id={v.id} name={v.name} active={v.active}/>}
        <div className="roster-actions24">
          {!v.step && <Link href={"/game/"+v.id} className="btn24 primary24">Игровой лист</Link>}
          <Link href={v.step?`/characters/${v.id}/edit`:`/game/${v.id}?profile=1`} className="btn24">{v.step ? "Продолжить" : "Профиль героя"}</Link>
          <form action={deleteCharacterAction}>
            <ActionProgress/>
            <input type="hidden" name="id" value={v.id}/>
            <input type="hidden" name="revision" value={v.revision}/>
            <ConfirmDeleteButton className="btn24 delete24" kind="hero" objectName={v.name}>
              Удалить
            </ConfirmDeleteButton>
          </form>
        </div>
      </article>
    ))}
  </div>;
}
