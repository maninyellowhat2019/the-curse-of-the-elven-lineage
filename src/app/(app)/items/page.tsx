import { Thumbnail } from "@/components/thumbnail";
import { cardName,itemOwnerVisible } from "@/lib/card";
import {timedRead} from "@/lib/performance";
import {Pagination} from "@/components/pagination";
import {PAGE_SIZE,pageNumber} from "@/lib/pagination";
import {FilterForm,FilterButton} from "@/components/filter-form";
import {ActionProgress} from "@/components/navigation-progress";
import { mediaUrl } from "@/lib/media-url";
import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { and, asc, desc, eq, ilike, or, isNull, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditItem, loadCharacterOptions } from "@/lib/items";
import { deleteItemAction } from "@/lib/actions/items";
import {
  ITEM_KINDS,
  ITEM_RARITIES,
  formatItemPrice,
  itemKindLabel,
  itemRarityLabel,
  type ItemKind,
  type ItemRarity,
} from "@/lib/dnd";
import { ItemKindIcon } from "@/components/item/item-kind-icon";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Предметы" };

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string; rarity?: string; owner?:string; sort?:string; conflict?:string; page?:string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const page=pageNumber(params.page);
  const query = (typeof params.q==="string"?params.q:"").trim().slice(0, 80);
  const kind = ITEM_KINDS.some((entry) => entry.key === params.kind) ? (params.kind as ItemKind) : null;
  const rarity = ITEM_RARITIES.some((entry) => entry.key === params.rarity)
    ? (params.rarity as ItemRarity)
    : null;

  const viewer = { userId: session.user.id, role: session.role };
  const ownerOptions=loadCharacterOptions(session.campaign.id,viewer);
  const owner=params.owner==="mine"||params.owner==="none"?params.owner:params.owner&&(await ownerOptions).some(o=>o.id===params.owner)?params.owner:"";
  const sort=["name","rarity","price","updated"].includes(params.sort??"")?params.sort:"name";
  const conditions: SQL[] = [eq(items.campaignId, session.campaign.id)];

  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    const search = or(
      ilike(items.name, pattern),
      and(
        ilike(cardName, pattern),
        or(eq(characters.isHidden, false), eq(characters.ownerId, session.user.id)),
      ),
    );

    if (search) {
      conditions.push(search);
    }
  }

  if (kind) {
    conditions.push(eq(items.kind, kind));
  }

  if (rarity) {
    conditions.push(eq(items.rarity, rarity));
  }

  if(owner==="mine") conditions.push(eq(characters.ownerId,session.user.id));
  else if(owner==="none") conditions.push(isNull(characters.id));
  else if(owner) conditions.push(eq(items.ownerCharacterId,owner));
  const order = sort==="updated"?desc(items.updatedAt):sort==="price"?desc(sql`${items.priceAmount}::bigint * case ${items.priceCoin} when 'pp' then 1000 when 'gp' then 100 when 'ep' then 50 when 'sp' then 10 else 1 end`):sort==="rarity"?desc(sql`case ${items.rarity} when 'artifact' then 6 when 'legendary' then 5 when 'veryRare' then 4 when 'rare' then 3 when 'uncommon' then 2 when 'common' then 1 else 0 end`):asc(items.name);
  const rowsPromise=timedRead("items.list",getDb()
    .select({
      id: items.id,
      name: items.name,
      revision: items.revision,
      kind: items.kind,
      rarity: items.rarity,
      hasPortrait: sql<boolean>`${items.portraitUrl} <> ''`,
      updatedAt: items.updatedAt,
      ownerCharacterId: characters.id,
      ownerName: cardName,
      ownerId: characters.ownerId,
      ownerHidden: characters.isHidden,
      weight: items.weight,
      priceAmount: items.priceAmount,
      priceCoin: items.priceCoin,
      createdBy: items.createdBy,
    })
    .from(items)
    .leftJoin(characters, and(eq(items.ownerCharacterId, characters.id),eq(characters.campaignId,session.campaign.id),itemOwnerVisible(session.user.id)))
    .where(and(...conditions))
    .orderBy(order,asc(items.name),asc(items.id)).limit(PAGE_SIZE+1).offset((page-1)*PAGE_SIZE));
  const [owners,results]=await Promise.all([ownerOptions,rowsPromise]);
  const hasNext=results.length>PAGE_SIZE,rows=results.slice(0,PAGE_SIZE);

  const filtersActive = Boolean(query || kind || rarity || owner || sort!=="name");

  return (
    <div className="space-y-6">
      {params.conflict && <p role="alert" className="err24">Запись изменилась. Удаление отменено. Проверьте актуальную версию.</p>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/items" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Предметы</h1>
          <p className="mt-1 text-sm text-muted">Общий справочник игровых предметов кампании.</p>
        </div>

        <Link
          href="/items/new"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новый предмет
        </Link>
      </div>

      <FilterForm key={JSON.stringify([query,kind,rarity,owner,sort])} action="/items" className="folio-frame rounded-2xl border border-line bg-panel p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Поиск по названию или владельцу"
            className={inputClass}
          />

          <select name="kind" defaultValue={kind ?? ""} className={inputClass} aria-label="Тип предмета">
            <option value="">Все типы</option>
            {ITEM_KINDS.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>

          <select name="rarity" defaultValue={rarity ?? ""} className={inputClass} aria-label="Редкость">
            <option value="">Любая редкость</option>
            {ITEM_RARITIES.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>

          <select name="owner" defaultValue={owner} className={inputClass} aria-label="Владелец">
            <option value="">Все владельцы</option><option value="mine">Мои персонажи</option><option value="none">Без владельца</option>
            {owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <select name="sort" defaultValue={sort} className={inputClass} aria-label="Сортировка"><option value="name">По названию</option><option value="rarity">По редкости</option><option value="price">По цене (дорогие сверху)</option><option value="updated">По обновлению</option></select>
          <FilterButton
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-ink transition hover:border-accent/40"
          >
            <Search className="size-4" />
            Найти
          </FilterButton>
        </div>

        {filtersActive ? (
          <Link
            href="/items"
            className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted transition hover:text-ink"
          >
            <X className="size-3.5" />
            Сбросить фильтры
          </Link>
        ) : null}
      </FilterForm>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center">
          <p className="text-sm text-muted">
            {filtersActive ? "Ничего не найдено. Попробуйте изменить запрос." : "Предметов пока нет."}
          </p>
          <Link
            href={filtersActive ? "/items" : "/items/new"}
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            {filtersActive ? "Сбросить фильтры" : "Добавить первый предмет"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((item) => {
            const editable = canEditItem(viewer, item);
            const ownerVisible = Boolean(
              item.ownerCharacterId &&
                item.ownerName &&
                (item.ownerHidden === false || item.ownerId === session.user.id),
            );
            const meta = [
              item.weight > 0 ? `${item.weight} фнт.` : "",
              formatItemPrice(item.priceAmount, item.priceCoin),
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <div key={item.id} className="relative">
                <Link
                  href={`/items/${item.id}`}
                  className={`folio-frame flex items-start gap-3 rounded-2xl border border-line bg-panel p-3 transition hover:border-accent/40 hover:bg-panel-2 ${
                    editable ? "pr-24" : ""
                  }`}
                >
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-accent/30 bg-panel-2">
                    {item.hasPortrait ? (
                      <Thumbnail src={mediaUrl("items",item.id,0,"thumb",item.updatedAt)} alt={item.name} className="size-full object-cover" />
                    ) : (
                      <ItemKindIcon kind={item.kind} className="size-6 text-accent" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-lg font-semibold">{item.name}</p>
                    <p className="truncate text-sm text-muted">
                      {itemKindLabel(item.kind)} · {itemRarityLabel(item.rarity)}
                    </p>
                    {ownerVisible ? (
                      <p className="mt-0.5 truncate text-xs text-muted">Владелец: {item.ownerName}</p>
                    ) : null}
                    {meta ? <p className="mt-0.5 truncate text-xs text-muted">{meta}</p> : null}
                  </div>
                </Link>

                {editable ? (
                  <div className="absolute right-2 top-2 flex gap-1">
                    <Link
                      href={`/items/${item.id}/edit`}
                      title="Редактировать"
                      aria-label="Редактировать"
                      className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-accent/40 hover:text-accent"
                    >
                      <Pencil className="size-4" />
                    </Link>

                    <form action={deleteItemAction}><ActionProgress/>
                      <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="revision" value={item.revision} />
                      <ConfirmDeleteButton
                        kind="item" objectName={item.name}
                        title="Удалить предмет"
                        ariaLabel="Удалить предмет"
                        className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-danger/40 hover:text-danger-ink"
                      >
                        <Trash2 className="size-4" />
                      </ConfirmDeleteButton>
                    </form>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      <Pagination path="/items" filters={{q:query,kind,rarity,owner,sort}} page={page} hasNext={hasNext}/>
    </div>
  );
}
