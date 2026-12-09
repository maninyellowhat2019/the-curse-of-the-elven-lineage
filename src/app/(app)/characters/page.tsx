import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { and, asc, eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { isDm } from "@/lib/permissions";
import { deleteCharacterAction, toggleCharacterHiddenAction } from "@/lib/actions/characters";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Персонажи" };

export default async function CharactersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const { tab } = await searchParams;
  const activeTab = tab === "npc" ? "npc" : "pc";

  const rows = await getDb()
    .select({
      id: characters.id,
      name: characters.name,
      kind: characters.kind,
      level: characters.level,
      race: characters.race,
      charClass: characters.charClass,
      subclass: characters.subclass,
      isHidden: characters.isHidden,
      portraitUrl: characters.portraitUrl,
      ownerId: characters.ownerId,
      ownerName: users.displayName,
    })
    .from(characters)
    .innerJoin(users, eq(users.id, characters.ownerId))
    .where(
      and(
        eq(characters.campaignId, session.campaign.id),
        or(eq(characters.ownerId, session.user.id), eq(characters.isHidden, false)),
      ),
    )
    .orderBy(asc(characters.name));

  const personal = rows.filter((row) => row.kind === "PC");
  const npc = rows.filter((row) => row.kind === "NPC");
  const visible = activeTab === "npc" ? npc : personal;

  const tabs = [
    { key: "pc", label: "Личные персонажи", count: personal.length },
    { key: "npc", label: "NPC", count: npc.length },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/characters" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Персонажи</h1>
          <p className="mt-1 text-sm text-muted">
            {activeTab === "npc" ? "Общие персонажи кампании." : "Персонажи участников кампании."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/characters/new"
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
          >
            <Plus className="size-4" />
            Новый персонаж
          </Link>
          {isDm(session.role) ? (
            <Link
              href="/characters/new?kind=npc"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-ink transition hover:border-accent/40"
            >
              <Plus className="size-4" />
              Новый NPC
            </Link>
          ) : null}
        </div>
      </div>

      <div className="flex gap-1 rounded-xl border border-line bg-panel p-1">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={`/characters?tab=${item.key}`}
            className={`flex-1 rounded-lg px-3 py-2 text-center text-sm transition ${
              activeTab === item.key
                ? "bg-accent-soft font-medium text-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            {item.label}
            <span className="ml-1.5 text-xs text-muted">{item.count}</span>
          </Link>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center">
          <p className="text-sm text-muted">
            {activeTab === "npc" ? "NPC пока нет." : "Здесь появятся ваши персонажи."}
          </p>
          <Link
            href={activeTab === "npc" ? "/characters/new?kind=npc" : "/characters/new"}
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            Создать первого
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <div key={item.id} className="relative">
              <Link
                href={`/characters/${item.id}`}
                className={`folio-frame flex items-start gap-3 rounded-2xl border border-line bg-panel p-3 pr-28 transition hover:border-accent/40 hover:bg-panel-2 ${
                  item.isHidden ? "border-dashed" : ""
                }`}
              >
                <div className="folio-portrait size-14 shrink-0 overflow-hidden rounded-xl border border-accent/30 bg-panel-2">
                  {item.portraitUrl ? (
                    <img src={item.portraitUrl} alt={item.name} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center font-serif text-2xl font-semibold text-accent">
                      {item.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-serif text-lg font-semibold">
                    <span className="truncate">{item.name}</span>
                    {item.isHidden ? <EyeOff className="size-3.5 shrink-0 text-muted" /> : null}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {[item.race, item.charClass, item.level ? `${item.level} ур.` : ""].filter(Boolean).join(" · ") ||
                      "Без описания"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted">Владелец: {item.ownerName}</p>
                </div>
              </Link>

              {item.ownerId === session.user.id ? (
                <div className="absolute right-2 top-2 flex gap-1">
                  <form action={toggleCharacterHiddenAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="hidden" value={item.isHidden ? "false" : "true"} />
                    <button
                      type="submit"
                      title={item.isHidden ? "Показать игрокам" : "Скрыть от игроков"}
                      aria-label={item.isHidden ? "Показать игрокам" : "Скрыть от игроков"}
                      className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-accent/40 hover:text-accent"
                    >
                      {item.isHidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    </button>
                  </form>

                  <Link
                    href={`/characters/${item.id}/edit`}
                    title="Редактировать"
                    aria-label="Редактировать"
                    className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-accent/40 hover:text-accent"
                  >
                    <Pencil className="size-4" />
                  </Link>

                  <form action={deleteCharacterAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="tab" value={activeTab} />
                    <ConfirmDeleteButton
                      message="Удалить персонажа? Действие необратимо."
                      title="Удалить персонажа"
                      ariaLabel="Удалить персонажа"
                      className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-danger/40 hover:text-danger-ink"
                    >
                      <Trash2 className="size-4" />
                    </ConfirmDeleteButton>
                  </form>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
