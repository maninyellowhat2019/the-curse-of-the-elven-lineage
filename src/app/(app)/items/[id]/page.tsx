import { cardName,itemOwnerVisible } from "@/lib/card";
import {ActionProgress} from "@/components/navigation-progress";
import { mediaUrl } from "@/lib/media-url";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { Pencil, Scale, Coins, UserRound } from "lucide-react";
import { getDb } from "@/db";
import { characters, items } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditItem } from "@/lib/items";
import { canViewCharacter } from "@/lib/characters";
import { deleteItemAction } from "@/lib/actions/items";
import { formatItemPrice, itemKindLabel, itemRarityLabel, type ItemRarity } from "@/lib/dnd";
import { ItemKindIcon } from "@/components/item/item-kind-icon";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { FolioMark } from "@/components/folio";

export const metadata: Metadata = { title: "Предмет" };

const RARITY_CLASS: Record<ItemRarity, string> = {
  common: "border-line bg-panel-2 text-ink",
  uncommon: "border-accent-2/30 bg-accent-2/10 text-patina-ink",
  rare: "border-rarity-rare/35 bg-rarity-rare/10 text-rarity-rare",
  veryRare: "border-rarity-very-rare/35 bg-rarity-very-rare/10 text-rarity-very-rare",
  legendary: "border-accent/40 bg-accent-soft text-accent",
  artifact: "border-rarity-artifact/35 bg-rarity-artifact/10 text-rarity-artifact",
  varies: "border-line bg-panel-2 text-ink",
};

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="folio-section-title mb-3 font-serif text-xl font-semibold uppercase tracking-wider text-ink"><FolioMark kind="diamond" className="size-5 text-accent" /><span>{title}</span></h2>
      {children}
    </section>
  );
}

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const [row] = await getDb()
    .select({items:{...getTableColumns(items),portraitUrl:sql<string>`case when ${items.portraitUrl} <> '' then 'present' else '' end`},characters:{id:characters.id,name:cardName,ownerId:characters.ownerId,isHidden:characters.isHidden}})
    .from(items)
    .leftJoin(characters, and(eq(items.ownerCharacterId, characters.id),eq(characters.campaignId,session.campaign.id),itemOwnerVisible(session.user.id)))
    .where(eq(items.id, id))
    .limit(1);
  const item = row?.items;
  const owner = row?.characters;

  if (!item || item.campaignId !== session.campaign.id) {
    notFound();
  }

  const viewer = { userId: session.user.id, role: session.role };
  const editable = canEditItem(viewer, item);
  const visibleOwner = owner && canViewCharacter(viewer, owner) ? owner : null;
  const price = formatItemPrice(item.priceAmount, item.priceCoin);
  const hasText = Boolean(item.properties.trim() || item.description.trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/items" className="text-sm text-muted transition hover:text-ink">
          ← Предметы
        </Link>

        {editable ? (
          <div className="flex gap-2">
            <Link
              href={`/items/${item.id}/edit`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
            >
              <Pencil className="size-4" />
              Редактировать
            </Link>

            <form action={deleteItemAction}><ActionProgress/>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="revision" value={item.revision} />
              <ConfirmDeleteButton
                kind="item" objectName={item.name}
                className="inline-flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink transition hover:bg-danger/20"
              >
                Удалить
              </ConfirmDeleteButton>
            </form>
          </div>
        ) : null}
      </div>

      <header className="folio-frame flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:flex-row sm:p-5">
        <div className="folio-portrait flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-accent/40 bg-panel-2">
          {item.portraitUrl ? (
            <img src={mediaUrl("items",item.id,0,"full",item.updatedAt)} alt={item.name} className="size-full object-cover" />
          ) : (
            <ItemKindIcon kind={item.kind} className="size-10 text-accent" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="min-w-0 break-words font-serif text-3xl font-semibold tracking-normal sm:text-4xl">{item.name}</h1>

          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-lg border border-line bg-panel-2 px-2 py-1 text-xs text-ink">
              {itemKindLabel(item.kind)}
            </span>
            <span className={`rounded-lg border px-2 py-1 text-xs ${RARITY_CLASS[item.rarity]}`}>
              {itemRarityLabel(item.rarity)}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
            {visibleOwner ? (
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="size-4 text-muted" />
                Владелец:{" "}
                <Link
                  href={`/characters/${visibleOwner.id}`}
                  className="text-ink transition hover:text-accent"
                >
                  {visibleOwner.name}
                </Link>
              </span>
            ) : null}
            {item.weight > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <Scale className="size-4 text-muted" />
                {item.weight} фнт.
              </span>
            ) : null}
            {price ? (
              <span className="inline-flex items-center gap-1.5">
                <Coins className="size-4 text-muted" />
                {price}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {item.properties.trim() ? (
        <Block title="Свойства и эффект">
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{item.properties}</p>
        </Block>
      ) : null}

      {item.description.trim() ? (
        <Block title="Описание">
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{item.description}</p>
        </Block>
      ) : null}

      {!hasText ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-4 text-sm text-muted">
          Описание пока не заполнено.
        </div>
      ) : null}
    </div>
  );
}
