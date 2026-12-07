import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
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

export const metadata: Metadata = { title: "Предмет" };

const RARITY_CLASS: Record<ItemRarity, string> = {
  common: "border-line bg-panel-2 text-zinc-300",
  uncommon: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  rare: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  veryRare: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  legendary: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  artifact: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  varies: "border-line bg-panel-2 text-zinc-300",
};

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400">{title}</h2>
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
    .select()
    .from(items)
    .leftJoin(characters, eq(items.ownerCharacterId, characters.id))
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
        <Link href="/items" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Предметы
        </Link>

        {editable ? (
          <div className="flex gap-2">
            <Link
              href={`/items/${item.id}/edit`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
            >
              <Pencil className="size-4" />
              Редактировать
            </Link>

            <form action={deleteItemAction}>
              <input type="hidden" name="id" value={item.id} />
              <ConfirmDeleteButton
                message="Удалить предмет? Действие необратимо."
                className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
              >
                Удалить
              </ConfirmDeleteButton>
            </form>
          </div>
        ) : null}
      </div>

      <header className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:flex-row sm:p-5">
        <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-panel-2">
          {item.portraitUrl ? (
            <img src={item.portraitUrl} alt={item.name} className="size-full object-cover" />
          ) : (
            <ItemKindIcon kind={item.kind} className="size-10 text-zinc-600" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{item.name}</h1>

          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-lg border border-line bg-panel-2 px-2 py-1 text-xs text-zinc-300">
              {itemKindLabel(item.kind)}
            </span>
            <span className={`rounded-lg border px-2 py-1 text-xs ${RARITY_CLASS[item.rarity]}`}>
              {itemRarityLabel(item.rarity)}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-zinc-400">
            {visibleOwner ? (
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="size-4 text-zinc-500" />
                Владелец:{" "}
                <Link
                  href={`/characters/${visibleOwner.id}`}
                  className="text-zinc-200 transition hover:text-accent"
                >
                  {visibleOwner.name}
                </Link>
              </span>
            ) : null}
            {item.weight > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <Scale className="size-4 text-zinc-500" />
                {item.weight} фнт.
              </span>
            ) : null}
            {price ? (
              <span className="inline-flex items-center gap-1.5">
                <Coins className="size-4 text-zinc-500" />
                {price}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {item.properties.trim() ? (
        <Block title="Свойства и эффект">
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-300">{item.properties}</p>
        </Block>
      ) : null}

      {item.description.trim() ? (
        <Block title="Описание">
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-300">{item.description}</p>
        </Block>
      ) : null}

      {!hasText ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel/50 p-4 text-sm text-zinc-500">
          Описание пока не заполнено.
        </div>
      ) : null}
    </div>
  );
}
