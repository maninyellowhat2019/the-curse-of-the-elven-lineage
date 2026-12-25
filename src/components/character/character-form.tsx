"use client";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import { Camera, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { createCharacterAction, updateCharacterAction, type CharacterActionState } from "@/lib/actions/characters";
import { MAX_ATTACKS, MAX_SPELLS, SPELL_DESCRIPTION_LIMIT, TEXT_LIMIT, type CharacterInput } from "@/lib/character-input";
import { imageFileToDataUrl } from "@/lib/image";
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
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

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
    <details className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5" open={["Имя и образ","Ресурсы героя"].includes(title)}>
      <summary className="mb-2 cursor-pointer">
        <span className="folio-section-title font-serif text-xl font-semibold tracking-wide text-ink">{title}</span>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </summary>
      <div className="space-y-4">{children}</div>
    </details>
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
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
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
  const [typing,setTyping]=useState<string|null>(null);
  return (
    <Field label={label}>
      <input type="number" inputMode="numeric" min={min} max={max}
        value={typing??value} onFocus={e=>e.target.select()} onBlur={()=>setTyping(null)}
        onChange={e=>{setTyping(e.target.value);onChange(e.target.value===""?min:Number(e.target.value))}}
        className={inputClass}/>
    </Field>
  );
}

function OptionalNumber({label,value,update,min=0,placeholder}:{label:string;value:number|null|undefined;update:(v:number|null)=>void;min?:number;placeholder?:string}){
  return <Field label={label}><input type="number" inputMode={min<0?undefined:"numeric"} min={min} max={9999}
    className={inputClass} placeholder={placeholder} value={value??""}
    onChange={e=>update(e.target.value===""?null:Number(e.target.value))}/></Field>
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
  maxLength = TEXT_LIMIT,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <textarea maxLength={maxLength}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} resize-y leading-relaxed`}
      />
      <small className="block text-right text-muted">{value.length} / {maxLength}</small>
    </Field>
  );
}

export function CharacterForm({
  initial,
  characterId,
  revision,
  canChooseKind, draftStep=1, saved=false,
}: {
  initial: CharacterInput;
  characterId?: string;
  revision?: number;
  canChooseKind: boolean; draftStep?:number; saved?:boolean;
}) {
  const step = draftStep;
  const [conditions,setConditions]=useState(initial.conditions.join(", "));
  const [dirty,setDirty]=useState(false);
  const [loading,setLoading]=useState(false);
  const [value, setValue] = useState<CharacterInput>(initial);
  const [portraitError, setPortraitError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<CharacterActionState, FormData>(
    characterId ? updateCharacterAction : createCharacterAction,
    {},
  );

  function update<K extends keyof CharacterInput>(key: K, next: CharacterInput[K]) {
    setDirty(true);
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
      setLoading(true);
      const dataUrl = await imageFileToDataUrl(file);
      update("portraitUrl", dataUrl);
      setPortraitError(null);
    } catch (error) {
      setPortraitError(error instanceof Error ? error.message : "Не удалось обработать изображение.");
    } finally {setLoading(false)}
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


  const pages=["Имя и образ","Ресурсы героя","Игровой лист","Просмотр и доступ"];
  const preview=[value.race,value.charClass,value.level+" ур."].filter(Boolean).join(" · ");
  return (
    <form onKeyDown={event=>{if(event.key==="Enter"&&event.target instanceof HTMLInputElement)event.preventDefault()}} action={formAction} className="space-y-4 editor24" onChange={()=>setDirty(true)}>
      <ActionProgress/>
      <fieldset disabled={pending||loading} className="space-y-4 min-w-0">
      <div className="flex">
        <div className="flex flex-1 gap-2" aria-label="Этапы создания">
          {pages.map((title,i)=><span key={title} className={"grow h-1 rounded "+(i<step?"bg-[#204838]":"bg-[#afa180]")}/>)}
        </div>
      </div>
      <p role="status">{pending?"Сохраняем…":loading?"Готовим портрет…":dirty?"Есть изменения":"Шаг "+step+" из 4"+(saved?" · Черновик сохранён":"")}</p>
      <input type="hidden" name="payload" value={JSON.stringify({...value,portraitUrl:!!characterId&&value.portraitUrl===initial.portraitUrl?"":value.portraitUrl,preservePortrait:!!characterId&&value.portraitUrl===initial.portraitUrl})} />
      {characterId ? <><input type="hidden" name="id" value={characterId} /><input type="hidden" name="revision" value={revision}/></> : null}

      {step===1&&<Section title="Имя и образ" hint="Для начала достаточно имени. Доступ для группы можно настроить в разделе «Просмотр и доступ».">
        <div className="flex gap-4 items-center flex-wrap">
          <div className="flex flex-col items-start gap-2">
            <label
              title={value.portraitUrl ? "Сменить портрет" : "Загрузить портрет"}
              className="group relative block size-24 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-line bg-panel-2 transition hover:border-accent/40"
            >
              {value.portraitUrl ? (
                <img src={value.portraitUrl} alt="Портрет" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center text-muted">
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
              <ConfirmDeleteButton
                kind="portrait" objectName={value.name}
                onConfirm={() => update("portraitUrl", "")}
                className="flex items-center gap-1.5 text-xs text-muted transition hover:text-danger-ink"
              >
                <X className="size-3.5" />
                Убрать
              </ConfirmDeleteButton>
            ) : null}
            {portraitError ? <p className="text-xs text-danger-ink">{portraitError}</p> : null}
          </div>

          <div className="flex-1 min-w-32">
            <TextField label="Имя персонажа" value={value.name} onChange={(next) => update("name", next)} maxLength={80} />
          </div>
        </div>

        {canChooseKind && !characterId ? (
          <div className="flex flex-wrap gap-2">
            {(["PC", "NPC"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setValue(prev=>({...prev,kind,isHidden:true}))}
                className={`rounded-xl border px-4 py-2 text-sm transition ${
                  value.kind === kind
                    ? "border-accent/60 bg-accent-soft text-accent"
                    : "border-line bg-panel-2 text-muted hover:text-ink"
                }`}
              >
                {kind === "PC" ? "Личный персонаж" : "NPC"}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Тип · <span className="text-ink">{value.kind === "NPC" ? "NPC" : "Личный персонаж"}</span>
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Раса" value={value.race} onChange={(next) => update("race", next)} maxLength={60} />
          <TextField label="Класс" value={value.charClass} onChange={(next) => update("charClass", next)} maxLength={60} />
          <NumberField label="Уровень" value={value.level} onChange={(next) => update("level", next)} min={1} max={20} />
        </div>
        <details className="space-y-3">
          <summary className="cursor-pointer">Подробности и личная биография</summary>
          <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Возраст" value={value.age} onChange={(next) => update("age", next)} maxLength={40} />
          <TextField label="Подкласс" value={value.subclass} onChange={(next) => update("subclass", next)} maxLength={60} />
          <TextField label="Предыстория" value={value.background} onChange={(next) => update("background", next)} maxLength={80} />
          <TextField label="Мировоззрение" value={value.alignment} onChange={(next) => update("alignment", next)} maxLength={60} />
          <NumberField label="Опыт" value={value.experience} onChange={(next) => update("experience", next)} min={0} max={999999} />
          </div>
        <TextArea label="Личная биография" value={value.bio} onChange={(next) => update("bio", next)} rows={4} />
        <TextArea label="Внешность" value={value.appearance} onChange={(next) => update("appearance", next)} rows={3} />
        <TextArea label="Предыстория и личные качества" value={value.backstory} onChange={(next) => update("backstory", next)} rows={4} />
        </details>
      </Section>}
      {step===2&&<Section title="Ресурсы героя" hint="Можно оставить нули и вернуться позже.">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Хиты: максимум" value={value.hpMax} onChange={(next) => update("hpMax", next)} max={9999} />
          <NumberField label="Хиты: текущие" value={value.hpCurrent} onChange={(next) => update("hpCurrent", next)} max={9999} />
        </div>
        <label className="flex gap-2 items-center"><input type="checkbox" checked={value.usesMagic} onChange={e=>update("usesMagic",e.target.checked)}/>Герой использует магию</label>
        {value.usesMagic&&<div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Мана · максимум" value={value.manaMax} onChange={v=>update("manaMax",v)} max={9999}/>
          <NumberField label="Мана · сейчас" value={value.mana} onChange={v=>update("mana",v)} max={9999}/>
        </div>}
      </Section>}
      {step===3&&<>
      <Section title="Бой">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <NumberField label="Временные хиты" value={value.hpTemp} onChange={(next) => update("hpTemp", next)} max={9999} />
          <TextField label="Кости хитов" value={value.hitDice} onChange={(next) => update("hitDice", next)} placeholder="9к8" maxLength={20} />
          <NumberField label="Класс доспехов" value={value.ac} onChange={(next) => update("ac", next)} max={99} />
          <NumberField label="Скорость, фт." value={value.speed} onChange={(next) => update("speed", next)} max={999} />
          <NumberField label="Тёмное зрение, фт." value={value.darkvision} onChange={(next) => update("darkvision", next)} max={999} />
          <NumberField label="Истощение" value={value.exhaustion} onChange={(next) => update("exhaustion", next)} min={0} max={6} />
        </div>

        <TextField
          label="Состояния (через запятую)"
          value={conditions}
          onChange={next=>{setConditions(next);update("conditions",next.split(",").map(x=>x.trim()).filter(Boolean))}}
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

        <div className="grid gap-2 text-sm text-muted sm:grid-cols-3">
          <p>Бонус мастерства <span className="text-ink">{formatModifier(prof)}</span></p>
          <p>Инициатива: <span className="text-ink">{formatModifier(abilityModifier(value.abilities.dex))}</span></p>
          <p>
            Пассивное восприятие:{" "}
            <span className="text-ink">
              {10 + abilityModifier(value.abilities.wis) + (value.skillProfs.perception ?? 0) * prof}
            </span>
          </p>
        </div>
      </Section>

      <Section title="Характеристики и навыки" hint="Бонус навыка зависит от характеристики и владения.">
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
                    <span className="block text-[10px] font-medium uppercase tracking-wide text-muted">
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
                    <p className="truncate text-xs text-muted">{ability.label}</p>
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
                        : "border-line bg-panel text-muted hover:text-ink"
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
                                  : "bg-muted/55"
                            }`}
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{skill.label}</span>
                          <span className="w-9 text-right text-xs text-muted">{formatModifier(bonus)}</span>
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

        <p className="text-xs text-muted">
          Бонус навыка = модификатор характеристики + бонус мастерства. Экспертиза удваивает бонус мастерства.
        </p>
      </Section>

      <Section title="Атаки">
        {value.attacks.length >= MAX_ATTACKS && <p>Достигнут лимит в {MAX_ATTACKS} атак.</p>}
        {value.attacks.length === 0 ? (
          <p className="text-sm text-muted">Пока нет атак.</p>
        ) : (
          <div className="space-y-3">
            {value.attacks.map((attack, index) => (
              <div key={index} className="grid gap-2 rounded-xl border border-line bg-panel-2 p-3 sm:grid-cols-[1.4fr_0.7fr_1fr_1fr_auto]">
                <TextField label="Название" value={attack.name} onChange={(next) => updateAttack(index, { name: next })} maxLength={80} />
                <TextField label="Бонус" value={attack.bonus} onChange={(next) => updateAttack(index, { bonus: next })} placeholder="+7" maxLength={20} />
                <TextField label="Урон" value={attack.damage} onChange={(next) => updateAttack(index, { damage: next })} placeholder="1к8+4" maxLength={80} />
                <TextField label="Личные заметки" value={attack.notes} onChange={(next) => updateAttack(index, { notes: next })} maxLength={300} />
                <ConfirmDeleteButton
                  kind="attack" objectName={attack.name}
                  onConfirm={() => update("attacks", value.attacks.filter((_, position) => position !== index))}
                  className="mt-5 flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:text-danger-ink"
                  ariaLabel="Удалить атаку"
                >
                  <Trash2 className="size-4" />
                </ConfirmDeleteButton>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          disabled={value.attacks.length >= MAX_ATTACKS}
          onClick={() => update("attacks", [...value.attacks, { name: "", bonus: "", damage: "", notes: "" }])}
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
        >
          <Plus className="size-4" />
          Добавить атаку
        </button>
      </Section>

      {value.usesMagic&&<Section title="Заклинания" hint="Мана списывается вручную.">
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
          <OptionalNumber label="Спасбросок" value={value.spellDcOverride} update={v=>update("spellDcOverride",v)} placeholder={"Авто · "+(spellDc??"—")}/>
          <OptionalNumber label="Бонус атаки" min={-9999} value={value.spellAttackOverride} update={v=>update("spellAttackOverride",v)} placeholder={"Авто · "+(spellAttack===null?"—":formatModifier(spellAttack))}/>
        </div>

        {value.spells.length >= MAX_SPELLS && <p>Достигнут лимит в {MAX_SPELLS} заклинаний.</p>}
        {value.spells.length === 0 ? (
          <p className="text-sm text-muted">Пока нет заклинаний.</p>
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
                    <OptionalNumber label="Стоимость в мане" value={spell.manaCost} update={v=>updateSpell(index,{manaCost:v})} placeholder="Не указана"/>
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
                  <ConfirmDeleteButton
                    kind="spell" objectName={spell.name}
                    onConfirm={() => update("spells", value.spells.filter((_, position) => position !== index))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition hover:text-danger-ink"
                    ariaLabel="Удалить заклинание"
                  >
                    <Trash2 className="size-4" />
                  </ConfirmDeleteButton>
                </div>

                <div className="grid gap-2 sm:grid-cols-4">
                  <TextField label="Время" value={spell.castingTime} onChange={(next) => updateSpell(index, { castingTime: next })} maxLength={40} />
                  <TextField label="Дистанция" value={spell.range} onChange={(next) => updateSpell(index, { range: next })} maxLength={40} />
                  <TextField label="Компоненты" value={spell.components} onChange={(next) => updateSpell(index, { components: next })} maxLength={40} />
                  <TextField label="Длительность" value={spell.duration} onChange={(next) => updateSpell(index, { duration: next })} maxLength={60} />
                </div>

                <TextArea label="Описание" maxLength={SPELL_DESCRIPTION_LIMIT} value={spell.description} onChange={(next) => updateSpell(index, { description: next })} rows={3} />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={value.spells.length >= MAX_SPELLS}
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
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
        >
          <Plus className="size-4" />
          Добавить заклинание
        </button>
      </Section>
}
      <Section title="Умения и черты" >
        <TextArea label="Умения и способности" value={value.features} onChange={(next) => update("features", next)} rows={5} />
        <TextArea label="Черты" value={value.traits} onChange={(next) => update("traits", next)} rows={4} />
      </Section>

      <Section title="Снаряжение" hint="Видно группе только при открытом листе.">
        <TextArea label="Инвентарь" value={value.equipment} onChange={(next) => update("equipment", next)} rows={4} />
        <div className="grid grid-cols-5 gap-2">
          {COINS.map((coin) => (
            <label key={coin.key} className="rounded-xl border border-line bg-panel-2 p-2 text-center">
              <span className="block text-[10px] uppercase tracking-wide text-muted" title={coin.title}>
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

      </>}
      {step===4&&<section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5 space-y-4">
        <h2 className="folio-section-title font-serif text-xl font-semibold tracking-wide text-ink">Просмотр и доступ</h2>
        <div className="space-y-2">
          <label className="share24">
            <input type="checkbox" checked={!value.isHidden} aria-describedby="share-description"
              onChange={e=>{update("isHidden",!e.target.checked);if(!e.target.checked)update("shareSheet",false)}}/>
            Показывать персонажа игрокам кампании
          </label>
          <label className="share24">
            <input type="checkbox" disabled={value.isHidden} checked={value.shareSheet}
              onChange={e=>update("shareSheet",e.target.checked)}/>
            Открыть игровой лист группе · только чтение
          </label>
          <p id="share-description" className="text-sm">
            Если открыть доступ, другие игроки увидят во вкладке «Персонажи» карточку с этой страницы.
            Портрет, раса, класс и уровень будут видны группе. При открытом листе также видны ресурсы, способности, атаки, снаряжение и магия. Личная биография и заметки всегда закрыты.
          </p>
        </div>
        <div className="access-grid24">
          <div className="space-y-4 min-w-0">
            <div className="space-y-1">
              <TextField label="Псевдоним для группы" value={value.publicName} onChange={v=>update("publicName",v)} maxLength={80}/>
              <p className="text-sm text-muted">Если оставить поле пустым, игроки увидят имя персонажа.</p>
            </div>
            <TextArea label={isNpc?"Что знает группа":"Биография для группы"} value={value.publicBio} onChange={v=>update("publicBio",v)}/>
          </div>
          <div className="preview24">
            <p className="text-sm mb-3 font-medium">{value.isHidden?"Предпросмотр · только для вас":"Так персонажа увидит группа"}</p>
            {value.portraitUrl&&<img src={value.portraitUrl} alt="Портрет"/>}
            <h3>{value.publicName.trim()||value.name}</h3>
            <p>{preview}</p>
            {value.publicBio.trim()&&<p className="mt-3 whitespace-pre-wrap text-left">{value.publicBio.trim()}</p>}
          </div>
        </div>
      </section>}
      {step===2&&(value.hpCurrent>value.hpMax||value.mana>value.manaMax)&&<div className="err24">Текущее значение не может превышать максимум.</div>}
      {state.error && <div role="alert" className="err24">{state.error} {state.conflict&&<button type="button" onClick={()=>window.location.reload()}>Обновить лист</button>}</div>}
      <div className="flex flex-wrap gap-3">
          {step>1&&<button className="btn24" name="step" value={step-1}>Назад</button>}
          <button className="btn24 primary24" name="step" value={step===4?0:step+1}>{step===4?"Завершить создание":"Далее"}</button>
          <button name="exit" value="1" className="btn24">Сохранить черновик</button>
          <input type="hidden" name="fallbackStep" value={step}/>
        {pending&&<span role="status">Сохраняем…</span>}
      </div>
      </fieldset>
    </form>
  );
}
