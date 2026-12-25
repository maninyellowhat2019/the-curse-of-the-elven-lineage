"use client";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import Link from "@/components/navigation-progress";
import { Camera, ImagePlus, X } from "lucide-react";
import { createItemAction, updateItemAction, type ItemActionState } from "@/lib/actions/items";
import { NAME_LIMIT, TEXT_LIMIT, emptyItemInput, type ItemInput } from "@/lib/item-input";
import { COINS, ITEM_KINDS, ITEM_RARITIES, type CoinKey, type ItemKind, type ItemRarity } from "@/lib/dnd";
import { imageFileToDataUrl } from "@/lib/image";
import { CharacterPicker, type CharacterOption } from "@/components/item/character-picker";
import { SubmitButton } from "@/components/form";

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="folio-section-title font-serif text-xl font-semibold tracking-wide text-ink">{title}</h2>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className ?? ""}`}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

export function ItemForm({
  initial,
  mode,
  revision,
  itemId,
  characterOptions,
}: {
  initial: ItemInput;
  mode: "create" | "edit";
  revision?: number;
  itemId?: string;
  characterOptions: CharacterOption[];
}) {
  const [baseRevision] = useState(revision);
  const [value, setValue] = useState<ItemInput>(initial ?? emptyItemInput());
  const [imageError, setImageError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<ItemActionState, FormData>(
    mode === "edit" ? updateItemAction : createItemAction,
    {},
  );

  function update<K extends keyof ItemInput>(key: K, next: ItemInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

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

    try {
      const dataUrl = await imageFileToDataUrl(file);
      update("portraitUrl", dataUrl);
      setImageError(null);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "Не удалось обработать изображение.");
    }
  }

  return (
    <form action={formAction} noValidate className="space-y-4"><ActionProgress/>
      <input type="hidden" name="revision" value={baseRevision ?? ""} />
      <input type="hidden" name="payload" value={JSON.stringify({...value,portraitUrl:mode==="edit"&&value.portraitUrl===initial.portraitUrl?"":value.portraitUrl,preservePortrait:mode==="edit"&&value.portraitUrl===initial.portraitUrl,ownerCharacterId:value.ownerCharacterId==="__KEEP__"?"":value.ownerCharacterId,preserveOwner:value.ownerCharacterId==="__KEEP__"})} />
      {itemId ? <input type="hidden" name="id" value={itemId} /> : null}

      {state.error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-ink">
          {state.error}
        </p>
      ) : null}

      <Section title="Основное" hint="Название, тип и владельца видят все участники кампании.">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex flex-col items-start gap-2">
            <label
              title={value.portraitUrl ? "Сменить изображение" : "Загрузить изображение"}
              className="group relative block size-24 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-line bg-panel-2 transition hover:border-accent/40"
            >
              {value.portraitUrl ? (
                <img src={value.portraitUrl} alt="Изображение предмета" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center text-muted">
                  <ImagePlus className="size-7" />
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-[10px] text-white">
                <Camera className="size-3" />
                {value.portraitUrl ? "Сменить" : "Загрузить"}
              </span>
              <input type="file" accept="image/*" onChange={handleImage} className="hidden" />
            </label>
            {value.portraitUrl ? (
              <ConfirmDeleteButton
                kind="image" objectName={value.name}
                onConfirm={() => update("portraitUrl", "")}
                className="flex items-center gap-1.5 text-xs text-muted transition hover:text-danger-ink"
              >
                <X className="size-3.5" />
                Убрать
              </ConfirmDeleteButton>
            ) : null}
            {imageError ? <p className="text-xs text-danger-ink">{imageError}</p> : null}
          </div>

          <div className="flex-1">
            <Field label="Название предмета">
              <input
                type="text"
                value={value.name}
                maxLength={NAME_LIMIT}
                placeholder="Например, Эликсир ночного зрения"
                onChange={(event) => update("name", event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Тип">
            <select
              value={value.kind}
              onChange={(event) => update("kind", event.target.value as ItemKind)}
              className={inputClass}
            >
              {ITEM_KINDS.map((kind) => (
                <option key={kind.key} value={kind.key}>
                  {kind.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Редкость">
            <select
              value={value.rarity}
              onChange={(event) => update("rarity", event.target.value as ItemRarity)}
              className={inputClass}
            >
              {ITEM_RARITIES.map((rarity) => (
                <option key={rarity.key} value={rarity.key}>
                  {rarity.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Владелец">
          <CharacterPicker
            value={value.ownerCharacterId}
            options={characterOptions}
            onChange={(next) => update("ownerCharacterId", next)}
          />
        </Field>
        <p className="text-xs text-muted">
          Владелец — персонаж этой кампании. Скрытые персонажи в списке не показываются.
        </p>
      </Section>

      <Section title="Вес и цена">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Вес, фнт.">
            <input
              type="number"
              min={0}
              max={99_999}
              value={value.weight}
              onChange={(event) => update("weight", event.target.value === "" ? 0 : Number(event.target.value))}
              className={inputClass}
            />
          </Field>

          <Field label="Цена">
            <input
              type="number"
              min={0}
              max={9_999_999}
              value={value.priceAmount}
              onChange={(event) => update("priceAmount", event.target.value === "" ? 0 : Number(event.target.value))}
              className={inputClass}
            />
          </Field>

          <Field label="Монета">
            <select
              value={value.priceCoin}
              onChange={(event) => update("priceCoin", event.target.value as CoinKey)}
              className={inputClass}
            >
              {COINS.map((coin) => (
                <option key={coin.key} value={coin.key}>
                  {coin.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Описание" hint="Свойства и текст видны всем участникам кампании.">
        <Field label="Свойства и эффект">
          <textarea
            value={value.properties}
            rows={4}
            maxLength={TEXT_LIMIT}
            placeholder="Что делает предмет, как настраивается, ограничения"
            onChange={(event) => update("properties", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>

        <Field label="Описание">
          <textarea
            value={value.description}
            rows={5}
            maxLength={TEXT_LIMIT}
            placeholder="Внешний вид, история, где найден"
            onChange={(event) => update("description", event.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </Field>
      </Section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:flex-1">
          <SubmitButton pending={pending}>
            {pending ? "Сохраняем…" : mode === "edit" ? "Сохранить изменения" : "Создать предмет"}
          </SubmitButton>
        </div>
        <Link
          href={mode === "edit" && itemId ? `/items/${itemId}` : "/items"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-center text-sm text-ink transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
