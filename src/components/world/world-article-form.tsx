"use client";

import { useActionState, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePen,
  ImagePlus,
  Lock,
  X,
} from "lucide-react";
import type { EntityKind } from "@/lib/dnd";
import type { WorldArticleType, WorldVisibility } from "@/db/schema";
import {
  WORLD_DEITY_LINK_TYPES,
  WORLD_RACE_FIELD_TYPES,
  WORLD_TYPE_HINT,
  WORLD_TYPE_LABEL,
  WORLD_TYPE_ORDER,
  WORLD_VISIBILITY_LABEL,
  worldParentTypes,
  worldTypeRequiresParent,
} from "@/lib/world-meta";
import {
  WORLD_BODY_LIMIT,
  WORLD_IMAGE_LIMIT,
  WORLD_SUMMARY_LIMIT,
  WORLD_TITLE_LIMIT,
  type WorldArticleInput,
} from "@/lib/world-input";
import { createWorldArticleAction, updateWorldArticleAction, type WorldActionState } from "@/lib/actions/world";
import { imageFileToDataUrl } from "@/lib/image";
import { SubmitButton } from "@/components/form";

export type WorldArticleOption = {
  id: string;
  title: string;
  type: WorldArticleType;
  parentId: string | null;
};

export type WorldCharacterOption = { id: string; name: string; kind: EntityKind };
export type WorldItemOption = { id: string; name: string; kind: string };
export type WorldRaceOption = { id: string; title: string };
export type WorldTagOption = { id: string; name: string };

export type WorldFormOptions = {
  articles: WorldArticleOption[];
  races: WorldRaceOption[];
  tags: WorldTagOption[];
  characters: WorldCharacterOption[];
  items: WorldItemOption[];
};

type ListKey =
  | "tagIds"
  | "deityIds"
  | "habitatIds"
  | "relatedIds"
  | "characterIds"
  | "itemIds";

type CheckboxItem = { id: string; label: string; hint?: string };

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold">{title}</h2>
        {hint ? <p className="mt-1 text-xs text-zinc-500">{hint}</p> : null}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-zinc-500">{hint}</span> : null}
    </label>
  );
}

function CheckboxGroup({
  title,
  hint,
  items,
  selected,
  onToggle,
  empty,
}: {
  title: string;
  hint?: string;
  items: CheckboxItem[];
  selected: string[];
  onToggle: (id: string) => void;
  empty: string;
}) {
  return (
    <details className="rounded-xl border border-line bg-panel-2">
      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm text-zinc-300 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-zinc-500">{selected.length > 0 ? selected.length : ""}</span>
      </summary>
      {hint ? <p className="border-t border-line px-3 py-2 text-xs text-zinc-500">{hint}</p> : null}
      <div className="max-h-56 space-y-0.5 overflow-y-auto border-t border-line p-2">
        {items.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-zinc-500">{empty}</p>
        ) : (
          items.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-panel"
            >
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={() => onToggle(item.id)}
                className="mt-0.5 size-4 shrink-0 accent-emerald-400"
              />
              <span className="min-w-0">
                <span className="block truncate text-zinc-200">{item.label}</span>
                {item.hint ? <span className="block text-xs text-zinc-500">{item.hint}</span> : null}
              </span>
            </label>
          ))
        )}
      </div>
    </details>
  );
}

export function WorldArticleForm({
  initial,
  mode,
  articleId,
  options,
  canCreateSecret,
}: {
  initial: WorldArticleInput;
  mode: "create" | "edit";
  articleId?: string;
  options: WorldFormOptions;
  canCreateSecret: boolean;
}) {
  const [value, setValue] = useState<WorldArticleInput>(initial);
  const [imageError, setImageError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<WorldActionState, FormData>(
    mode === "edit" ? updateWorldArticleAction : createWorldArticleAction,
    {},
  );

  function update<K extends keyof WorldArticleInput>(key: K, next: WorldArticleInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  function toggleId(key: ListKey, id: string) {
    setValue((previous) => {
      const list = previous[key];
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

      return { ...previous, [key]: next };
    });
  }

  function changeType(next: WorldArticleType) {
    setValue((previous) => ({
      ...previous,
      type: next,
      parentId: null,
      raceId: null,
      deityIds: [],
      habitatIds: [],
      characterIds: [],
      itemIds: [],
    }));
  }

  const parentTypes = worldParentTypes(value.type);
  const parentRequired = worldTypeRequiresParent(value.type);

  const descendantIds = useMemo(() => {
    const result = new Set<string>();

    if (!articleId) {
      return result;
    }

    const byParent = new Map<string, string[]>();

    for (const article of options.articles) {
      if (!article.parentId) {
        continue;
      }

      const children = byParent.get(article.parentId) ?? [];
      children.push(article.id);
      byParent.set(article.parentId, children);
    }

    const stack = [articleId];

    while (stack.length > 0) {
      const current = stack.pop()!;

      for (const child of byParent.get(current) ?? []) {
        if (!result.has(child)) {
          result.add(child);
          stack.push(child);
        }
      }
    }

    return result;
  }, [articleId, options.articles]);

  const parentOptions = options.articles.filter(
    (article) =>
      parentTypes.includes(article.type) &&
      article.id !== articleId &&
      !descendantIds.has(article.id),
  );

  const deityOptions = options.articles
    .filter((article) => article.type === "DEITY")
    .map((article) => ({ id: article.id, label: article.title }));

  const habitatOptions = options.articles
    .filter((article) => article.type === "RACE" || article.type === "LOCATION")
    .map((article) => ({
      id: article.id,
      label: article.title,
      hint: article.type === "RACE" ? "Раса" : "Локация",
    }));

  const relatedOptions = options.articles
    .filter((article) => article.id !== articleId)
    .map((article) => ({
      id: article.id,
      label: article.title,
      hint: WORLD_TYPE_LABEL[article.type],
    }));

  async function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setImageError("Выберите файл изображения.");
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      setImageError("Файл слишком большой: до 12 МБ.");
      return;
    }

    if (value.images.length >= WORLD_IMAGE_LIMIT) {
      setImageError(`Можно добавить не больше ${WORLD_IMAGE_LIMIT} изображений.`);
      return;
    }

    try {
      const dataUrl = await imageFileToDataUrl(file, 1280, 0.82);
      update("images", [...value.images, dataUrl]);
      setImageError(null);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "Не удалось обработать изображение.");
    }
  }

  function moveImage(index: number, direction: -1 | 1) {
    const target = index + direction;

    if (target < 0 || target >= value.images.length) {
      return;
    }

    const next = [...value.images];
    [next[index], next[target]] = [next[target], next[index]];
    update("images", next);
  }

  const visibilityOptions: { value: WorldVisibility; icon: typeof Eye; hint: string }[] = [
    {
      value: "PUBLIC",
      icon: Eye,
      hint: "Видна всем участникам кампании.",
    },
    {
      value: "DRAFT",
      icon: FilePen,
      hint: "Видна автору и мастеру, пока вы не опубликуете статью.",
    },
    {
      value: "SECRET",
      icon: Lock,
      hint: "Видит только мастер. Создавать и открывать секреты может мастер.",
    },
  ];

  return (
    <form action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="payload" value={JSON.stringify(value)} />
      {articleId ? <input type="hidden" name="id" value={articleId} /> : null}

      {state.error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {state.error}
        </p>
      ) : null}

      <Section title="Основное" hint={WORLD_TYPE_HINT[value.type]}>
        <Field label="Тип статьи">
          <select
            value={value.type}
            onChange={(event) => changeType(event.target.value as WorldArticleType)}
            className={inputClass}
          >
            {WORLD_TYPE_ORDER.map((type) => (
              <option key={type} value={type}>
                {WORLD_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Название" hint={`До ${WORLD_TITLE_LIMIT} символов, уникально в кампании`}>
          <input
            type="text"
            value={value.title}
            maxLength={WORLD_TITLE_LIMIT}
            placeholder="Например, Лесной союз"
            onChange={(event) => update("title", event.target.value)}
            className={inputClass}
          />
        </Field>

        <Field label="Краткое описание" hint={`До ${WORLD_SUMMARY_LIMIT} символов`}>
          <textarea
            value={value.summary}
            rows={3}
            maxLength={WORLD_SUMMARY_LIMIT}
            placeholder="Одно-два предложения для списка статей"
            onChange={(event) => update("summary", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>

        <Field
          label="Полный текст"
          hint={`До ${WORLD_BODY_LIMIT.toLocaleString("ru-RU")} символов. Названия других статей станут ссылками автоматически.`}
        >
          <textarea
            value={value.body}
            rows={16}
            maxLength={WORLD_BODY_LIMIT}
            placeholder="История, устройство, обычаи, важные детали"
            onChange={(event) => update("body", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
      </Section>

      <Section
        title="Иерархия и раса"
        hint="Раса — корень мира. Государство и бог входят в расу, город и локация — в расу, государство или другую локацию."
      >
        {parentRequired ? (
          <Field
            label="Родительская статья"
            hint={
              parentTypes.length > 0
                ? `Можно выбрать: ${parentTypes.map((type) => WORLD_TYPE_LABEL[type]).join(", ")}.`
                : undefined
            }
          >
            <select
              value={value.parentId ?? ""}
              onChange={(event) => update("parentId", event.target.value || null)}
              className={inputClass}
            >
              <option value="">Выберите родителя</option>
              {parentOptions.map((article) => (
                <option key={article.id} value={article.id}>
                  {article.title} — {WORLD_TYPE_LABEL[article.type]}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm text-zinc-500">
            У этого типа статьи нет родителя: связи задаются ниже.
          </p>
        )}

        {WORLD_RACE_FIELD_TYPES.has(value.type) ? (
          <Field label="Раса" hint="Необязательно. Помогает фильтровать статьи по народу.">
            <select
              value={value.raceId ?? ""}
              onChange={(event) => update("raceId", event.target.value || null)}
              className={inputClass}
            >
              <option value="">Не указана</option>
              {options.races.map((race) => (
                <option key={race.id} value={race.id}>
                  {race.title}
                </option>
              ))}
            </select>
          </Field>
        ) : value.type === "STATE" || value.type === "DEITY" ? (
          <p className="rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm text-zinc-500">
            Раса определяется родительской статьёй.
          </p>
        ) : null}
      </Section>

      <Section title="Связи" hint="Связи показываются на карточке статьи и помогают переходить между материалами мира.">
        {WORLD_DEITY_LINK_TYPES.has(value.type) ? (
          <CheckboxGroup
            title="Боги"
            hint="Божества, связанные с этой статьёй: покровители, храмы, культы."
            items={deityOptions}
            selected={value.deityIds}
            onToggle={(id) => toggleId("deityIds", id)}
            empty="В мире пока нет статей о богах."
          />
        ) : null}

        {value.type === "BESTIARY" ? (
          <CheckboxGroup
            title="Места обитания"
            hint="Можно выбрать несколько рас и локаций."
            items={habitatOptions}
            selected={value.habitatIds}
            onToggle={(id) => toggleId("habitatIds", id)}
            empty="Пока нет рас и локаций, к которым можно привязать существо."
          />
        ) : null}

        {["SETTLEMENT", "LOCATION", "HISTORY", "LEGEND", "CHARACTER"].includes(value.type) ? (
          <CheckboxGroup
            title="Персонажи"
            hint="Ссылки на карточки из раздела «Персонажи»."
            items={options.characters.map((character) => ({
              id: character.id,
              label: character.name,
              hint: character.kind === "NPC" ? "NPC" : "Персонаж игрока",
            }))}
            selected={value.characterIds}
            onToggle={(id) => toggleId("characterIds", id)}
            empty="В кампании пока нет доступных персонажей."
          />
        ) : null}

        {["STATE", "SETTLEMENT", "LOCATION", "HISTORY", "LEGEND", "CHARACTER"].includes(value.type) ? (
          <CheckboxGroup
            title="Предметы"
            hint="Ссылки на карточки из раздела «Предметы»."
            items={options.items.map((item) => ({
              id: item.id,
              label: item.name,
              hint: item.kind,
            }))}
            selected={value.itemIds}
            onToggle={(id) => toggleId("itemIds", id)}
            empty="В кампании пока нет предметов."
          />
        ) : null}

        <CheckboxGroup
          title="Связанные статьи"
          hint="Произвольные ссылки на любые статьи мира."
          items={relatedOptions}
          selected={value.relatedIds}
          onToggle={(id) => toggleId("relatedIds", id)}
          empty="Других статей пока нет."
        />
      </Section>

      <Section title="Теги" hint="Теги ведёт мастер; здесь можно выбрать подходящие.">
        {options.tags.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Тегов пока нет.{" "}
            {canCreateSecret ? (
              <Link href="/world/tags" className="text-accent hover:underline">
                Добавить теги
              </Link>
            ) : (
              "Мастер может добавить их в разделе «Теги»."
            )}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {options.tags.map((tag) => {
              const checked = value.tagIds.includes(tag.id);

              return (
                <label
                  key={tag.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                    checked
                      ? "border-accent/50 bg-accent-soft text-accent"
                      : "border-line bg-panel-2 text-zinc-400 hover:border-accent/30"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId("tagIds", tag.id)}
                    className="sr-only"
                  />
                  {tag.name}
                </label>
              );
            })}
          </div>
        )}
      </Section>

      <Section
        title="Изображения"
        hint={`До ${WORLD_IMAGE_LIMIT} штук. Первое станет обложкой, его видно в списке.`}
      >
        {value.images.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {value.images.map((source, index) => (
              <div
                key={`${index}-${source.slice(0, 32)}`}
                className="relative overflow-hidden rounded-xl border border-line bg-panel-2"
              >
                <img
                  src={source}
                  alt={`Изображение ${index + 1}`}
                  className="aspect-video w-full object-cover"
                />
                {index === 0 ? (
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-white">
                    Обложка
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-black/65 px-1.5 py-1">
                  <button
                    type="button"
                    aria-label="Сдвинуть левее"
                    disabled={index === 0}
                    onClick={() => moveImage(index, -1)}
                    className="rounded p-1 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Убрать изображение"
                    onClick={() =>
                      update(
                        "images",
                        value.images.filter((_, imageIndex) => imageIndex !== index),
                      )
                    }
                    className="rounded p-1 text-white/80 transition hover:bg-red-500/40 hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть правее"
                    disabled={index === value.images.length - 1}
                    onClick={() => moveImage(index, 1)}
                    className="rounded p-1 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-30"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {imageError ? (
          <p role="alert" className="text-sm text-red-300">
            {imageError}
          </p>
        ) : null}

        {value.images.length < WORLD_IMAGE_LIMIT ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line bg-panel-2 px-4 py-2.5 text-sm text-zinc-300 transition hover:border-accent/40">
            <ImagePlus className="size-4" />
            Добавить изображение
            <input type="file" accept="image/*" onChange={handleImage} className="hidden" />
          </label>
        ) : null}
      </Section>

      <Section title="Видимость">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {visibilityOptions
            .filter((option) => option.value !== "SECRET" || canCreateSecret)
            .map((option) => {
              const checked = value.visibility === option.value;
              const Icon = option.icon;

              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    checked
                      ? "border-accent/50 bg-accent-soft text-zinc-100"
                      : "border-line bg-panel-2 text-zinc-400 hover:border-accent/30"
                  }`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    value={option.value}
                    checked={checked}
                    onChange={() => update("visibility", option.value)}
                    className="sr-only"
                  />
                  <Icon className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="block text-sm font-medium">
                      {WORLD_VISIBILITY_LABEL[option.value]}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500">{option.hint}</span>
                  </span>
                </label>
              );
            })}
        </div>
      </Section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:flex-1">
          <SubmitButton pending={pending}>
            {pending
              ? "Сохраняем…"
              : mode === "edit"
                ? "Сохранить изменения"
                : "Создать статью"}
          </SubmitButton>
        </div>
        <Link
          href={mode === "edit" && articleId ? `/world/${articleId}` : "/world"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-zinc-300 transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
