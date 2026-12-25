import {ActionProgress} from "@/components/navigation-progress";
import { mediaUrl } from "@/lib/media-url";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditItem, loadCharacterOptions } from "@/lib/items";
import { itemToInput } from "@/lib/item-input";
import { deleteItemAction } from "@/lib/actions/items";
import { ItemForm } from "@/components/item/item-form";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Редактирование предмета" };

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const [item] = await getDb().select({...getTableColumns(items),portraitUrl:sql<string>`case when ${items.portraitUrl} <> '' then 'present' else '' end`}).from(items).where(eq(items.id, id)).limit(1);

  if (!item || item.campaignId !== session.campaign.id) {
    notFound();
  }

  if (!canEditItem({ userId: session.user.id, role: session.role }, item)) {
    notFound();
  }

  const characterOptions = await loadCharacterOptions(session.campaign.id, {
    userId: session.user.id,
    role: session.role,
  });

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/items/${item.id}`} className="text-sm text-muted transition hover:text-ink">
          ← К предмету
        </Link>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-normal sm:text-4xl">Редактирование: {item.name}</h1>
      </div>

      <ItemForm
        initial={{...itemToInput({...item,portraitUrl:item.portraitUrl?mediaUrl("items",item.id,0,"full",item.updatedAt):""}),ownerCharacterId:item.ownerCharacterId&&!characterOptions.some(c=>c.id===item.ownerCharacterId)?"__KEEP__":item.ownerCharacterId??""}}
        mode="edit"
        itemId={item.id} revision={item.revision}
        characterOptions={characterOptions}
      />

      <form action={deleteItemAction} className="rounded-2xl border border-line bg-panel p-4"><ActionProgress/>
        <p className="text-sm font-medium">Удалить предмет</p>
        <p className="mt-1 text-sm text-muted">Карточка будет удалена без возможности восстановления.</p>
        <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="revision" value={item.revision} />
        <div className="mt-3">
          <ConfirmDeleteButton kind="item" objectName={item.name}>
            Удалить предмет
          </ConfirmDeleteButton>
        </div>
      </form>
    </div>
  );
}
