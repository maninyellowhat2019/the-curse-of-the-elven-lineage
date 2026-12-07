import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { emptyItemInput } from "@/lib/item-input";
import { loadCharacterOptions } from "@/lib/items";
import { ItemForm } from "@/components/item/item-form";

export const metadata: Metadata = { title: "Новый предмет" };

export default async function NewItemPage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const characterOptions = await loadCharacterOptions(session.campaign.id, {
    userId: session.user.id,
    role: session.role,
  });

  return (
    <div className="space-y-5">
      <div>
        <Link href="/items" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Предметы
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Новый предмет</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Карточка видна всем участникам кампании. Править её сможешь ты и мастер.
        </p>
      </div>

      <ItemForm initial={emptyItemInput()} mode="create" characterOptions={characterOptions} />
    </div>
  );
}
