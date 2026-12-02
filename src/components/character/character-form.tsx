"use client";

import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import { Camera, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { createCharacterAction, updateCharacterAction, type CharacterActionState } from "@/lib/actions/characters";
import type { CharacterInput } from "@/lib/character-input";
import {
  ABILITIES,
  COINS,
  SKILLS,
  SPELL_LEVELS,
  SPELL_SCHOOLS,
  abilityModifier,
  formatModifier,
  proficiencyBonus,
  saveModifier,
  spellAttackBonus,
  spellLevelLabel,
  spellSaveDc,
  type Attack,
  type SkillRank,
  type Spell,
} from "@/lib/dnd";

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
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 ${className ?? ""}`}>
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 999,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.value === "" ? min : Number(event.target.value))}
        className={inputClass}
      />
    </Field>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <Field label={label}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
    </Field>
  );
}

function TextArea({
  label,
  value,
  onChange,
  rows = 4,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <textarea
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} resize-y leading-relaxed`}
      />
    </Field>
  );
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось прочитать изображение."));
    };
    image.src = url;
  });
}

async function resizeImage(file: File, maxSide = 512, quality = 0.82): Promise<string> {
  const image = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Браузер не поддерживает обработку изображений.");
  }

  context.drawImage(image, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", quality);
}

export function CharacterForm({
  initial,
  mode,
  characterId,
  canChooseKind,
}: {
  initial: CharacterInput;
  mode: "create" | "edit";
  characterId?: string;
  canChooseKind: boolean;
}) {
  const [value, setValue] = useState<CharacterInput>(initial);
  const [portraitError, setPortraitError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<CharacterActionState, FormData>(
    mode === "edit" ? updateCharacterAction : createCharacterAction,
    {},
  );

  function update<K extends keyof CharacterInput>(key: K, next: CharacterInput[K]) {
    setValue((previous) => ({ ...previous, [key]: next }));
  }

  const prof = proficiencyBonus(value.level);
  const isNpc = value.kind === "NPC";
  const spellDc = spellSaveDc(value.spellAbility, value.abilities, prof);
  const spellAttack = spellAttackBonus(value.spellAbility, value.abilities, prof);

  async function handlePortrait(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setPortraitError("Выберите файл изображения.");
      return;
    }

    try {
      const dataUrl = await resizeImage(file);
      update("portraitUrl", dataUrl);
      setPortraitError(null);
    } catch (error) {
      setPortraitError(error instanceof Error ? error.message : "Не удалось обработать изображение.");
    }
  }

  function updateAttack(index: number, patch: Partial<Attack>) {
    update(
      "attacks",
      value.attacks.map((attack, position) => (position === index ? { ...attack, ...patch } : attack)),
    );
  }

  function updateSpell(index: number, patch: Partial<Spell>) {
    update(
      "spells",
      value.spells.map((spell, position) => (position === index ? { ...spell, ...patch } : spell)),
    );
  }

  return (
    <form action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="payload" value={JSON.stringify(value)} />
      {characterId ? <input type="hidden" name="id" value={characterId} /> : null}

      {state.error ? (
        <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {state.error}
        </p>
      ) : null}

      <Section title="Основное" hint="Имя, внешность и биография видны всем участникам кампании.">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex flex-col items-start gap-2">
            <label
              title={value.portraitUrl ? "Сменить портрет" : "Загрузить портрет"}
              className="group relative block size-24 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-line bg-panel-2 transition hover:border-accent/40"
            >
              {value.portraitUrl ? (
                <img src={value.portraitUrl} alt="Портрет" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center text-zinc-600">
                  <ImagePlus className="size-7" />
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-[10px] text-white">
                <Camera className="size-3" />
                {value.portraitUrl ? "Сменить" : "Загрузить"}
              </span>
              <input type="file" accept="image/*" onChange={handlePortrait} className="hidden" />
            </label>
            {value.portraitUrl ? (
              <button
                type="button"
                onClick={() => update("portraitUrl", "")}
                className="flex items-center gap-1.5 text-xs text-zinc-500 transition hover:text-red-300"
              >
                <X className="size-3.5" />
                Убрать
              </button>
            ) : null}
            {portraitError ? <p className="text-xs text-red-300">{portraitError}</p> : null}
          </div>

          <div className="flex-1">
            <TextField label="Имя персонажа" value={value.name} onChange={(next) => update("name", next)} maxLength={80} />
          </div>
        </div>

        {canChooseKind && mode === "create" ? (
          <div className="flex flex-wrap gap-2">
            {(["PC", "NPC"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => update("kind", kind)}
                className={`rounded-xl border px-4 py-2 text-sm transition ${
                  value.kind === kind
                    ? "border-accent/60 bg-accent-soft text-accent"
                    : "border-line bg-panel-2 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {kind === "PC" ? "Личный персонаж" : "NPC"}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-400">
            Тип: <span className="text-zinc-200">{value.kind === "NPC" ? "NPC" : "Личный персонаж"}</span>
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="Возраст" value={value.age} onChange={(next) => update("age", next)} maxLength={40} />
          <TextField label="Раса" value={value.race} onChange={(next) => update("race", next)} maxLength={60} />
          <TextField label="Класс" value={value.charClass} onChange={(next) => update("charClass", next)} maxLength={60} />
          <TextField label="Подкласс" value={value.subclass} onChange={(next) => update("subclass", next)} maxLength={60} />
          <NumberField label="Уровень" value={value.level} onChange={(next) => update("level", next)} min={1} max={20} />
          <TextField label="Предыстория" value={value.background} onChange={(next) => update("background", next)} maxLength={80} />
          <TextField label="Мировоззрение" value={value.alignment} onChange={(next) => update("alignment", next)} maxLength={60} />
          <NumberField label="Опыт" value={value.experience} onChange={(next) => update("experience", next)} min={0} max={999999} />
        </div>

        <TextArea label="Биография" value={value.bio} onChange={(next) => update("bio", next)} rows={4} />
        <TextArea label="Внешность" value={value.appearance} onChange={(next) => update("appearance", next)} rows={3} />
        <TextArea label="Предыстория и личные качества" value={value.backstory} onChange={(next) => update("backstory", next)} rows={4} />

        <label className="flex items-start gap-3 rounded-xl border border-line bg-panel-2 p-3">
          <input
            type="checkbox"
            checked={value.isHidden}
            onChange={(event) => update("isHidden", event.target.checked)}
            className="mt-0.5 size-4 accent-[#e0a84e]"
          />
          <span className="text-sm">
            {value.kind === "NPC" ? "Скрыть NPC от игроков" : "Скрыть персонажа"}
            <span className="mt-0.5 block text-xs text-zinc-500">
              {value.kind === "NPC"
                ? "Игроки не увидят NPC, пока вы его не откроете. Удобно для ещё не введённых в игру."
                : "Лист не увидят даже мастер и другие игроки."}
            </span>
          </span>
        </label>
      </Section>

      <Section
        title="Характеристики и навыки"
        hint={
          isNpc
            ? "Игроки увидят статблок NPC. Бонус навыка считается от характеристики и владения."
            : "Видно только тебе. Бонус навыка считается от характеристики и владения."
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ABILITIES.map((ability) => {
            const score = value.abilities[ability.key];
            const modifier = abilityModifier(score);
            const saveProficient = value.saveProfs.includes(ability.key);
            const save = saveModifier(value.abilities, value.saveProfs, ability.key, prof);
            const skills = SKILLS.filter((skill) => skill.ability === ability.key);

            return (
              <div key={ability.key} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex items-center gap-3">
                  <label className="w-16 shrink-0">
                    <span className="block text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                      {ability.short}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={score}
                      onChange={(event) =>
                        update("abilities", {
                          ...value.abilities,
                          [ability.key]: Number(event.target.value || 0),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-line bg-panel px-2 py-1 text-center text-lg font-semibold outline-none transition focus:border-accent/60"
                    />
                  </label>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-zinc-400">{ability.label}</p>
                    <p className="text-sm font-semibold text-accent">{formatModifier(modifier)}</p>
                  </div>

                  <button
                    type="button"
                    title="Владение спасброском"
                    onClick={() =>
                      update(
                        "saveProfs",
                        saveProficient
                          ? value.saveProfs.filter((key) => key !== ability.key)
                          : [...value.saveProfs, ability.key],
                      )
                    }
                    className={`shrink-0 rounded-lg border px-2 py-1.5 text-xs transition ${
                      saveProficient
                        ? "border-accent/60 bg-accent-soft text-accent"
                        : "border-line bg-panel text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Спас. {formatModifier(save)}
                  </button>
                </div>

                {skills.length > 0 ? (
                  <div className="mt-2 space-y-1 border-l-2 border-accent/20 pl-2">
                    {skills.map((skill) => {
                      const rank = value.skillProfs[skill.key] ?? 0;
                      const bonus = modifier + rank * prof;

                      return (
                        <div key={skill.key} className="flex items-center gap-1.5">
                          <span
                            className={`size-1.5 shrink-0 rounded-full ${
                              rank === 2
                                ? "bg-accent ring-1 ring-accent/40"
                                : rank === 1
                                  ? "bg-accent"
                                  : "bg-zinc-700"
                            }`}
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{skill.label}</span>
                          <span className="w-9 text-right text-xs text-zinc-400">{formatModifier(bonus)}</span>
                          <select
                            value={rank}
                            onChange={(event) =>
                              update("skillProfs", {
                                ...value.skillProfs,
                                [skill.key]: Number(event.target.value) as SkillRank,
                              })
                            }
                            className="rounded-md border border-line bg-panel px-1 py-0.5 text-[11px] outline-none"
                          >
                            <option value={0}>—</option>
                            <option value={1}>Владение</option>
                            <option value={2}>Экспертиза</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-zinc-500">
          Бонус навыка = модификатор характеристики + бонус владения. Экспертиза удваивает бонус владения.
        </p>
      </Section>

      <Section title="Бой" hint={isNpc ? "Игроки увидят эти значения в статблоке NPC." : "Видно только тебе."}>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <NumberField label="Хиты: максимум" value={value.hpMax} onChange={(next) => update("hpMax", next)} max={9999} />
          <NumberField label="Хиты: текущие" value={value.hpCurrent} onChange={(next) => update("hpCurrent", next)} max={9999} />
          <NumberField label="Временные хиты" value={value.hpTemp} onChange={(next) => update("hpTemp", next)} max={9999} />
          <TextField label="Кости хитов" value={value.hitDice} onChange={(next) => update("hitDice", next)} placeholder="9к8" maxLength={20} />
          <NumberField label="Класс доспеха" value={value.ac} onChange={(next) => update("ac", next)} max={99} />
          <NumberField label="Скорость, фт." value={value.speed} onChange={(next) => update("speed", next)} max={999} />
          <NumberField label="Тёмное зрение, фт." value={value.darkvision} onChange={(next) => update("darkvision", next)} max={999} />
          <NumberField label="Истощение" value={value.exhaustion} onChange={(next) => update("exhaustion", next)} min={0} max={6} />
        </div>

        <TextField
          label="Состояния (через запятую)"
          value={value.conditions.join(", ")}
          onChange={(next) =>
            update(
              "conditions",
              next
                .split(",")
                .map((entry) => entry.trim())
                .filter(Boolean),
            )
          }
          placeholder="Отравлен, Испуган"
        />

        <label className="flex items-center gap-3 rounded-xl border border-line bg-panel-2 p-3 text-sm">
          <input
            type="checkbox"
            checked={value.inspiration}
            onChange={(event) => update("inspiration", event.target.checked)}
            className="size-4 accent-[#e0a84e]"
          />
          Героическое вдохновение
        </label>

        <div className="grid gap-2 text-sm text-zinc-400 sm:grid-cols-3">
          <p>Бонус владения: <span className="text-zinc-200">{formatModifier(prof)}</span></p>
          <p>Инициатива: <span className="text-zinc-200">{formatModifier(abilityModifier(value.abilities.dex))}</span></p>
          <p>
            Пассивное восприятие:{" "}
            <span className="text-zinc-200">
              {10 + abilityModifier(value.abilities.wis) + (value.skillProfs.perception ?? 0) * prof}
            </span>
          </p>
        </div>
      </Section>

      <Section title="Атаки" hint="Видно всем участникам кампании.">
        {value.attacks.length === 0 ? (
          <p className="text-sm text-zinc-500">Пока нет атак.</p>
        ) : (
          <div className="space-y-3">
            {value.attacks.map((attack, index) => (
              <div key={index} className="grid gap-2 rounded-xl border border-line bg-panel-2 p-3 sm:grid-cols-[1.4fr_0.7fr_1fr_1fr_auto]">
                <TextField label="Название" value={attack.name} onChange={(next) => updateAttack(index, { name: next })} maxLength={80} />
                <TextField label="Бонус" value={attack.bonus} onChange={(next) => updateAttack(index, { bonus: next })} placeholder="+7" maxLength={20} />
                <TextField label="Урон" value={attack.damage} onChange={(next) => updateAttack(index, { damage: next })} placeholder="1к8+4" maxLength={80} />
                <TextField label="Заметки" value={attack.notes} onChange={(next) => updateAttack(index, { notes: next })} maxLength={300} />
                <button
                  type="button"
                  onClick={() => update("attacks", value.attacks.filter((_, position) => position !== index))}
                  className="mt-5 flex h-9 w-9 items-center justify-center rounded-lg border border-line text-zinc-500 transition hover:text-red-300"
                  aria-label="Удалить атаку"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => update("attacks", [...value.attacks, { name: "", bonus: "", damage: "", notes: "" }])}
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
        >
          <Plus className="size-4" />
          Добавить атаку
        </button>
      </Section>

      <Section title="Заклинания" hint="Видно всем участникам кампании.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Базовая характеристика">
            <select
              value={value.spellAbility}
              onChange={(event) =>
                update("spellAbility", event.target.value as CharacterInput["spellAbility"])
              }
              className={inputClass}
            >
              <option value="none">Нет</option>
              {ABILITIES.map((ability) => (
                <option key={ability.key} value={ability.key}>
                  {ability.label}
                </option>
              ))}
            </select>
          </Field>
          <p className="self-end text-sm text-zinc-400">
            Сл спасброска: <span className="text-zinc-200">{spellDc ?? "—"}</span>
          </p>
          <p className="self-end text-sm text-zinc-400">
            Бонус атаки: <span className="text-zinc-200">{spellAttack === null ? "—" : formatModifier(spellAttack)}</span>
          </p>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">Ячейки заклинаний</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
            {SPELL_LEVELS.filter((level) => level > 0).map((level) => (
              <label key={level} className="rounded-xl border border-line bg-panel-2 p-2 text-center">
                <span className="block text-[10px] uppercase tracking-wide text-zinc-500">{level} ур.</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={value.spellSlots[String(level)] ?? 0}
                  onChange={(event) =>
                    update("spellSlots", {
                      ...value.spellSlots,
                      [String(level)]: Number(event.target.value || 0),
                    })
                  }
                  className="mt-1 w-full bg-transparent text-center text-lg font-semibold outline-none"
                />
              </label>
            ))}
          </div>
        </div>

        {value.spells.length === 0 ? (
          <p className="text-sm text-zinc-500">Пока нет заклинаний.</p>
        ) : (
          <div className="space-y-3">
            {value.spells.map((spell, index) => (
              <div key={index} className="space-y-3 rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-[1.6fr_0.6fr_1fr]">
                    <TextField label="Название" value={spell.name} onChange={(next) => updateSpell(index, { name: next })} maxLength={80} />
                    <Field label="Уровень">
                      <select
                        value={spell.level}
                        onChange={(event) => updateSpell(index, { level: Number(event.target.value) })}
                        className={inputClass}
                      >
                        {SPELL_LEVELS.map((level) => (
                          <option key={level} value={level}>
                            {spellLevelLabel(level)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Школа">
                      <select
                        value={spell.school}
                        onChange={(event) => updateSpell(index, { school: event.target.value })}
                        className={inputClass}
                      >
                        <option value="">—</option>
                        {SPELL_SCHOOLS.map((school) => (
                          <option key={school} value={school}>
                            {school}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <button
                    type="button"
                    onClick={() => update("spells", value.spells.filter((_, position) => position !== index))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-zinc-500 transition hover:text-red-300"
                    aria-label="Удалить заклинание"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-4">
                  <TextField label="Время" value={spell.castingTime} onChange={(next) => updateSpell(index, { castingTime: next })} maxLength={40} />
                  <TextField label="Дистанция" value={spell.range} onChange={(next) => updateSpell(index, { range: next })} maxLength={40} />
                  <TextField label="Компоненты" value={spell.components} onChange={(next) => updateSpell(index, { components: next })} maxLength={40} />
                  <TextField label="Длительность" value={spell.duration} onChange={(next) => updateSpell(index, { duration: next })} maxLength={60} />
                </div>

                <TextArea label="Описание" value={spell.description} onChange={(next) => updateSpell(index, { description: next })} rows={3} />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            update("spells", [
              ...value.spells,
              {
                name: "",
                level: 0,
                school: "",
                castingTime: "",
                range: "",
                components: "",
                duration: "",
                description: "",
              },
            ])
          }
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
        >
          <Plus className="size-4" />
          Добавить заклинание
        </button>
      </Section>

      <Section title="Умения и черты" hint="Видно всем участникам кампании.">
        <TextArea label="Умения и способности" value={value.features} onChange={(next) => update("features", next)} rows={5} />
        <TextArea label="Черты" value={value.traits} onChange={(next) => update("traits", next)} rows={4} />
      </Section>

      <Section title="Снаряжение" hint={isNpc ? "Игроки увидят снаряжение и монеты NPC." : "Видно только тебе."}>
        <TextArea label="Инвентарь" value={value.equipment} onChange={(next) => update("equipment", next)} rows={4} />
        <div className="grid grid-cols-5 gap-2">
          {COINS.map((coin) => (
            <label key={coin.key} className="rounded-xl border border-line bg-panel-2 p-2 text-center">
              <span className="block text-[10px] uppercase tracking-wide text-zinc-500" title={coin.title}>
                {coin.label}
              </span>
              <input
                type="number"
                min={0}
                value={value.coins[coin.key]}
                onChange={(event) =>
                  update("coins", { ...value.coins, [coin.key]: Number(event.target.value || 0) })
                }
                className="mt-1 w-full bg-transparent text-center text-sm font-semibold outline-none"
              />
            </label>
          ))}
        </div>
      </Section>

      <Section title="Заметки" hint={isNpc ? "Личные записи мастера. Игроки их не увидят." : "Видно только тебе."}>
        <TextArea label="Личные заметки" value={value.notes} onChange={(next) => update("notes", next)} rows={6} />
      </Section>

      <div className="sticky bottom-16 z-10 flex items-center gap-3 rounded-2xl border border-line bg-surface/95 p-3 backdrop-blur lg:bottom-0">
        <button
          type="submit"
          disabled={pending}
          className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Сохраняем…" : mode === "edit" ? "Сохранить изменения" : "Создать персонажа"}
        </button>
        <Link
          href={characterId ? `/characters/${characterId}` : "/characters"}
          className="rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-sm text-zinc-300 transition hover:border-accent/40"
        >
          Отмена
        </Link>
      </div>
    </form>
  );
}
