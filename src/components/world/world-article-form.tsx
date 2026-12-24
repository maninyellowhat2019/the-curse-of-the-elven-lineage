"use client";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Thumbnail } from "@/components/thumbnail";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useMemo, useState, useRef, type ChangeEvent, type ReactNode } from "react";
import { explicitWorldReferences, worldPlainText } from "@/lib/world-text";
import Link from "@/components/navigation-progress";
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
  WORLD_CHARACTER_LINK_TYPES,
  WORLD_ITEM_LINK_TYPES,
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
  WORLD_IMAGE_TOTAL_LIMIT,
  WORLD_IMAGE_UPLOAD_TARGET,
  WORLD_LINK_LIMIT,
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
  raceId: string | null;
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
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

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
    <section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">{title}</h2>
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
  const [query, setQuery] = useState("");
  const chosen = new Set(selected);
  const term = query.trim().toLowerCase();
  const visibleItems = items.filter((item) => chosen.has(item.id) || `${item.label} ${item.hint ?? ""}`.toLowerCase().includes(term));
  return (
    <details className="rounded-xl border border-line bg-panel-2" open={selected.length ? true : undefined}>
      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm text-zinc-300 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-zinc-500">{selected.length > 0 ? selected.length : ""}</span>
      </summary>
      {hint ? <p className="border-t border-line px-3 py-2 text-xs text-zinc-500">{hint}</p> : null}
      {items.length > 6 && <div className="border-t border-line p-2"><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по названию" aria-label={`Поиск: ${title}`} className={inputClass} /></div>}
      <div className="max-h-56 space-y-0.5 overflow-y-auto border-t border-line p-2">
        {items.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-zinc-500">{empty}</p>
        ) : (
          visibleItems.length === 0 ? <p className="px-2 py-1.5 text-xs text-muted">Ничего не найдено.</p> : visibleItems.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-panel"
            >
              <input
                type="checkbox"
                checked={chosen.has(item.id)}
                disabled={!chosen.has(item.id) && selected.length >= WORLD_LINK_LIMIT}
                onChange={() => onToggle(item.id)}
                className="mt-0.5 size-4 shrink-0 accent-emerald-400"
              />
              <span className="min-w-0">
                <span className="block break-words text-ink">{item.label}</span>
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
  canChangeVisibility = true,
  preserveParent = false,
  revision,
}: {
  initial: WorldArticleInput;
  mode: "create" | "edit";
  articleId?: string;
  options: WorldFormOptions;
  canCreateSecret: boolean;
  canChangeVisibility?: boolean;
  preserveParent?: boolean;
  revision?: string;
}) {
  const editor=useRef<HTMLTextAreaElement>(null);
  const [refTarget,setRefTarget]=useState("");
  const [refText,setRefText]=useState("");
  const [refQuery,setRefQuery]=useState("");
  const [refError,setRefError]=useState("");
  const [value, setValue] = useState<WorldArticleInput>(initial);
  const byId = useMemo(() => new Map(options.articles.map(a => [a.id, a])), [options.articles]);
  const selectedTags = new Set(value.tagIds);
  const references = useMemo(() => explicitWorldReferences(value.body), [value.body]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const newImageSize = (images: string[]) => images.reduce((sum, image) => sum + (initial.images.includes(image) ? 0 : image.length), 0);
  const imageTotal = newImageSize(value.images);
  const payload = { ...value, images: value.images.map((image) => {
    const index = mode === "edit" ? initial.images.indexOf(image) : -1;
    return index >= 0 ? { existing: index } : image;
  }) };
  const [state, formAction, pending] = useActionState<WorldActionState, FormData>(
    mode === "edit" ? updateWorldArticleAction : createWorldArticleAction,
    {},
  );

  function update<K extends keyof WorldArticleInput>(key: K, next: WorldArticleInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  function insertReference(){
    const el=editor.current; if(!el)return;
    const selected=refTarget===articleId?undefined:byId.get(refTarget);
    const label=(refText||el.value.slice(el.selectionStart,el.selectionEnd)||selected?.title||"").trim();
    if(!selected||!label||label.length>200||/[\[\]|\r\n]/.test(label)){setRefError("Выберите статью и текст до 200 символов без скобок, вертикальной черты или переносов.");return;}
    const key=crypto.randomUUID().replace(/-/g,"").slice(0,12);
    const start=el.selectionStart,end=el.selectionEnd;
    const marker=`[[${label}|ref-${key}]]`;
    const body=value.body.slice(0,start)+marker+value.body.slice(end);
    const refs = explicitWorldReferences(body);
    const keys = new Set(refs.map(ref => ref.key));
    if(body.length>WORLD_BODY_LIMIT||refs.length>60){setRefError("Превышен лимит текста или 60 ссылок.");return;}
    setValue(prev=>({...prev,body,inlineLinks:{...Object.fromEntries(Object.entries(prev.inlineLinks??{}).filter(([k])=>keys.has(k))),[key]:selected.id}}));setRefError("");setRefText("");
    requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start+marker.length,start+marker.length);});
  }

  function toggleId(key: ListKey, id: string) {
    setValue((previous) => {
      const list = previous[key];
      if (!list.includes(id) && list.length >= WORLD_LINK_LIMIT) return previous;
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

      return { ...previous, [key]: next };
    });
  }

  function changeType(next: WorldArticleType) {
    setValue((previous) => {
      const parent = byId.get(previous.parentId??"");
      return { ...previous, type: next,
        parentId: parent && worldParentTypes(next).includes(parent.type) ? parent.id : null,
        raceId: WORLD_RACE_FIELD_TYPES.has(next) ? previous.raceId : null,
        deityIds: WORLD_DEITY_LINK_TYPES.has(next) ? previous.deityIds : [],
        habitatIds: next === "BESTIARY" ? previous.habitatIds : [],
        characterIds: WORLD_CHARACTER_LINK_TYPES.has(next) ? previous.characterIds : [],
        itemIds: WORLD_ITEM_LINK_TYPES.has(next) ? previous.itemIds : [],
      };
    });
  }

  function changeParent(id: string | null) {
    const parent = byId.get(id??"");
    setValue((previous) => ({ ...previous, parentId: id,
      raceId: WORLD_RACE_FIELD_TYPES.has(previous.type) && !previous.raceId && parent
        ? (parent.type === "RACE" ? parent.id : parent.raceId) : previous.raceId }));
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
    .filter((article) => article.type === "DEITY" && article.id !== articleId)
    .map((article) => ({ id: article.id, label: article.title }));

  const habitatOptions = options.articles
    .filter((article) => article.id !== articleId && (article.type === "RACE" || article.type === "LOCATION"))
    .map((article) => ({
      id: article.id,
      label: article.title,
      hint: article.type === "RACE" ? "Раса" : "Города и локации",
    }));

  const relatedOptions = options.articles
    .filter((article) => article.id !== articleId)
    .map((article) => ({
      id: article.id,
      label: article.title,
      hint: WORLD_TYPE_LABEL[article.type],
    }));

  async function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || imageBusy) return;
    setImageBusy(true);
    setImageError(null);
    const next = [...value.images];
    const errors: string[] = [];
    try {
      for (const file of files) {
        if (next.length >= WORLD_IMAGE_LIMIT) { errors.push(`Можно добавить не больше ${WORLD_IMAGE_LIMIT} изображений.`); break; }
        if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) { errors.push(`${file.name}: выберите изображение до 12 МБ.`); continue; }
        try {
          let dataUrl = await imageFileToDataUrl(file, 1280, 0.82);
          for (const quality of [0.72, 0.6, 0.48]) {
            if (dataUrl.length <= WORLD_IMAGE_UPLOAD_TARGET) break;
            dataUrl = await imageFileToDataUrl(file, 1280, quality);
          }
          if (dataUrl.length > WORLD_IMAGE_UPLOAD_TARGET) dataUrl = await imageFileToDataUrl(file, 960, 0.65);
          if (newImageSize(next) + (initial.images.includes(dataUrl) ? 0 : dataUrl.length) > WORLD_IMAGE_TOTAL_LIMIT) {
            errors.push(`${file.name}: превышен общий размер галереи.`); continue;
          }
          next.push(dataUrl);
        } catch { errors.push(`${file.name}: не удалось обработать изображение.`); }
      }
      update("images", next);
      setImageError(errors.length ? errors.join(" ") : null);
    } finally { setImageBusy(false); }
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
      hint: "Видна автору и мастеру, до публикации статьи.",
    },
    {
      value: "SECRET",
      icon: Lock,
      hint: "Видит только мастер. Создавать и открывать секреты может мастер.",
    },
  ];

  return (
    <form action={formAction} noValidate className="space-y-4"><ActionProgress/>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      {articleId ? <><input type="hidden" name="id" value={articleId} /><input type="hidden" name="revision" value={revision ?? ""} /></> : null}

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

        <Field label="Название" hint={`До ${WORLD_TITLE_LIMIT} символов, уникально среди доступных вам статей`}>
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
            ref={editor}
            value={value.body}
            rows={16}
            maxLength={WORLD_BODY_LIMIT}
            placeholder="История, устройство, обычаи, важные детали"
            onChange={(event) => update("body", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
        <div className="space-y-2 rounded-xl border border-line bg-panel-2 p-3">
          <h3 className="font-medium">Внутренняя ссылка</h3>
          <p className="text-xs text-muted">Выделите фразу в тексте или задайте отображаемый текст. Ссылка не зависит от названия статьи.</p>
          <input className={inputClass} aria-label="Поиск статьи для ссылки" placeholder="Поиск статьи" value={refQuery} onChange={e=>setRefQuery(e.target.value)}/>
          <select className={inputClass} aria-label="Целевая статья" value={refTarget} onChange={e=>setRefTarget(e.target.value)}><option value="">Выберите статью…</option>{options.articles.filter(a=>a.id!==articleId&&(a.id===refTarget||a.title.toLowerCase().includes(refQuery.toLowerCase()))).map(a=><option key={a.id} value={a.id}>{a.title} — {WORLD_TYPE_LABEL[a.type]}</option>)}</select>
          <input className={inputClass} value={refText} onChange={e=>setRefText(e.target.value)} placeholder="Отображаемый текст (необязательно)" aria-label="Отображаемый текст ссылки" maxLength={200}/>
          <button type="button" className="rounded-xl border border-accent/40 px-3 py-2 text-sm text-accent" disabled={!refTarget} onClick={insertReference}>Вставить ссылку</button>
          {refError&&<p role="alert" className="text-sm text-danger-ink">{refError}</p>}
          {references.map((r,i)=><div key={i} className="flex items-center justify-between gap-2 text-xs"><span className="break-words">{r.label} → {byId.get(value.inlineLinks?.[r.key]??"")?.title??"Недоступная ссылка"}</span><button type="button" className="shrink-0 text-muted underline" onClick={()=>update("body",value.body.slice(0,r.index)+r.label+value.body.slice(r.index+r.raw.length))}>Убрать ссылку</button></div>)}
          {!!references.length&&<details><summary className="cursor-pointer text-xs text-muted">Предпросмотр текста</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm">{worldPlainText(value.body)}</p></details>}
        </div>
      </Section>

      {(parentRequired || WORLD_RACE_FIELD_TYPES.has(value.type)) && <Section
        title="Иерархия и раса"
        hint="Раса — корень мира. Государство и бог входят в расу, города и локации — в расу, государство или другое место."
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
              onChange={(event) => changeParent(event.target.value || null)}
              className={inputClass}
            >
              <option value="">{preserveParent && value.type === initial.type ? "Оставить прежнего родителя" : "Выберите родителя"}</option>
              {parentOptions.map((article) => (
                <option key={article.id} value={article.id}>
                  {article.title} — {WORLD_TYPE_LABEL[article.type]}
                </option>
              ))}
            </select>
            {!parentOptions.length && !(preserveParent && value.type === initial.type) && <span className="block text-sm text-danger-ink">Сначала создайте подходящую родительскую статью.</span>}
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
      </Section>}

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

        {WORLD_CHARACTER_LINK_TYPES.has(value.type) ? (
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

        {WORLD_ITEM_LINK_TYPES.has(value.type) ? (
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
        {canCreateSecret && <Link prefetch={false} href="/world/tags" target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-accent underline underline-offset-2">Управление тегами (новая вкладка)</Link>}
        {options.tags.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Тегов пока нет.{" "}
            {canCreateSecret ? (
              <Link prefetch={false} href="/world/tags" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                Добавить теги
              </Link>
            ) : (
              "Мастер может добавить их в разделе «Теги»."
            )}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {options.tags.map((tag) => {
              const checked = selectedTags.has(tag.id);

              return (
                <label
                  key={tag.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition focus-within:ring-2 focus-within:ring-accent/50 ${
                    checked
                      ? "border-accent/50 bg-accent-soft text-accent"
                      : "border-line bg-panel-2 text-zinc-400 hover:border-accent/30"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && value.tagIds.length >= WORLD_LINK_LIMIT}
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
        <p className="text-xs text-muted">{value.images.length} из {WORLD_IMAGE_LIMIT} · новые: {(imageTotal / 1_000_000).toFixed(2)} из 3,30 МБ. Изображения сжимаются до 1280 px или меньше.</p>
        {imageTotal > WORLD_IMAGE_TOTAL_LIMIT && <p role="alert" className="text-sm text-danger-ink">Новые изображения слишком большие. Добавляйте их по частям.</p>}
        {value.images.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {value.images.map((source, index) => (
              <div
                key={`${index}-${source.slice(0, 32)}`}
                className="relative overflow-hidden rounded-xl border border-line bg-panel-2"
              >
                <Thumbnail
                  src={source}
                  alt={`Изображение ${index + 1}`}
                  className="aspect-video w-full object-contain"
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
                    disabled={imageBusy || index === 0}
                    onClick={() => moveImage(index, -1)}
                    className="rounded p-1 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <ConfirmDeleteButton
                    kind="image" objectName={`${value.title} · изображение ${index+1}`}
                    ariaLabel="Убрать изображение"
                    disabled={imageBusy}
                    onConfirm={() =>
                      update(
                        "images",
                        value.images.filter((_, imageIndex) => imageIndex !== index),
                      )
                    }
                    className="rounded p-1 text-white/80 transition hover:bg-red-500/40 hover:text-white"
                  >
                    <X className="size-3.5" />
                  </ConfirmDeleteButton>
                  <button
                    type="button"
                    aria-label="Сдвинуть правее"
                    disabled={imageBusy || index === value.images.length - 1}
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
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed focus-within:ring-2 focus-within:ring-accent/50 border-line bg-panel-2 px-4 py-2.5 text-sm text-zinc-300 transition hover:border-accent/40">
            <ImagePlus className="size-4" />
            {imageBusy ? "Обработка изображений…" : "Добавить изображения"}
            <input type="file" multiple disabled={imageBusy} accept="image/*" onChange={handleImage} className="sr-only" />
          </label>
        ) : null}
      </Section>

      <Section title="Видимость" hint={canChangeVisibility ? undefined : "Менять видимость может только автор статьи или мастер."}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {visibilityOptions
            .filter((option) => option.value !== "SECRET" || canCreateSecret)
            .map((option) => {
              const checked = value.visibility === option.value;
              const Icon = option.icon;

              return (
                <label
                  key={option.value}
                  className={`flex items-start gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-accent/50 ${canChangeVisibility ? "cursor-pointer" : "cursor-not-allowed"} ${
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
                    disabled={!canChangeVisibility}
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
          <SubmitButton pending={pending || imageBusy || imageTotal > WORLD_IMAGE_TOTAL_LIMIT}>
            {pending
              ? "Сохраняем…"
              : mode === "edit"
                ? "Сохранить изменения"
                : "Создать статью"}
          </SubmitButton>
        </div>
        <Link prefetch={false}
          href={mode === "edit" && articleId ? `/world/${articleId}` : "/world"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-zinc-300 transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
