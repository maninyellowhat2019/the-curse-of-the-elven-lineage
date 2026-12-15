import { PlayPanel } from "./play-panel";
import type { ReactNode } from "react";
import { EyeOff, Shield } from "lucide-react";
import type { Character } from "@/db/schema";
import { FolioMark } from "@/components/folio";
import type { FolioMarkKind } from "@/lib/sections";
import {
  ABILITIES,
  COINS,
  SKILLS,
  SPELL_LEVELS,
  abilityModifier,
  formatModifier,
  passivePerception,
  proficiencyBonus,
  saveModifier,
  skillModifier,
  spellAttackBonus,
  spellLevelLabel,
  spellSaveDc,
} from "@/lib/dnd";

function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "accent" }) {
  return (
    <span
      className={`rounded-sm border px-2 py-0.5 text-[11px] uppercase tracking-wide ${
        tone === "accent"
          ? "border-accent/40 bg-accent-soft text-accent"
          : "border-line bg-panel-2 text-muted"
      }`}
    >
      {children}
    </span>
  );
}

function Block({ title, children, ornament = "star" }: { title: string; children: ReactNode; ornament?: FolioMarkKind }) {
  return (
    <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="folio-section-title mb-3 font-serif text-xl font-semibold uppercase tracking-wider text-ink"><FolioMark kind={ornament} className="size-5 text-accent" /><span>{title}</span></h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="folio-ability-card min-w-0 rounded-xl border border-line bg-panel-2 px-3 py-3">
      <p className="text-[11px] font-medium uppercase leading-tight tracking-wide text-muted">{label}</p>
      <p className="folio-ability-score mt-1 break-words font-serif text-2xl font-bold leading-tight text-ink sm:text-3xl">{value}</p>
    </div>
  );
}

function TextBlock({ text }: { text: string }) {
  return <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{text}</p>;
}

export function CharacterSheet({
  character,
  privateVisible,
  isOwner,
}: {
  character: Character;
  privateVisible: boolean;
  isOwner: boolean;
}) {
  const prof = proficiencyBonus(character.level);
  const spellDc = spellSaveDc(character.spellAbility, character.abilities, prof);
  const spellAttack = spellAttackBonus(character.spellAbility, character.abilities, prof);
  const meta = [
    character.race,
    character.charClass ? `${character.charClass}${character.level ? `, ${character.level} ур.` : ""}` : "",
    character.subclass,
    character.background,
  ].filter(Boolean);

  const groupedSpells = SPELL_LEVELS.map((level) => ({
    level,
    spells: character.spells.filter((spell) => spell.level === level),
  })).filter((group) => group.spells.length > 0);

  return (
    <div className="space-y-4">
      <header className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="folio-portrait size-24 shrink-0 overflow-hidden rounded-2xl border border-accent/40 bg-panel-2">
            {character.portraitUrl ? (
              <img src={character.portraitUrl} alt={character.name} className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center font-serif text-4xl font-semibold text-accent">
                {character.name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words font-serif text-3xl font-semibold tracking-normal sm:text-4xl">{character.name}</h1>
              {character.kind === "NPC" ? <Badge tone="accent">NPC</Badge> : null}
              {character.isHidden ? (
                <Badge>
                  <EyeOff className="mr-1 inline size-3" />
                  Скрыт
                </Badge>
              ) : null}
            </div>

            {meta.length > 0 ? <p className="mt-1 text-sm text-muted">{meta.join(" · ")}</p> : null}

            <div className="mt-3 flex flex-wrap gap-2">
              {character.age ? <Badge>Возраст: {character.age}</Badge> : null}
              {character.alignment ? <Badge>{character.alignment}</Badge> : null}
              {character.kind === "PC" && privateVisible ? (
                <Badge>Опыт: {character.experience}</Badge>
              ) : null}
              <Badge>Бонус владения: {formatModifier(prof)}</Badge>
            </div>
          </div>
        </div>

        {character.bio ? (
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2 text-[11px] uppercase tracking-wide text-muted">Биография</p>
            <TextBlock text={character.bio} />
          </div>
        ) : null}
      </header>

      {isOwner && <PlayPanel c={{id:character.id,revision:character.revision,hpCurrent:character.hpCurrent,hpMax:character.hpMax,hpTemp:character.hpTemp,inspiration:character.inspiration,conditions:character.conditions,concentration:character.concentration,deathSuccesses:character.deathSuccesses,deathFailures:character.deathFailures,spellSlots:character.spellSlots,spellSlotsUsed:character.spellSlotsUsed,level:character.level,hitDiceSpent:character.hitDiceSpent,abilities:character.abilities,saveProfs:character.saveProfs,skillProfs:character.skillProfs}}/>}
      {privateVisible ? (
        <>
          <Block title="Характеристики и навыки">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {ABILITIES.map((ability) => {
                const score = character.abilities[ability.key];
                const modifier = abilityModifier(score);
                const saveProficient = character.saveProfs.includes(ability.key);
                const skills = SKILLS.filter((skill) => skill.ability === ability.key);

                return (
                  <div key={ability.key} className="folio-ability-card rounded-xl border border-line bg-panel-2 p-4">
                    <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{ability.label}</p>
                        <p className="folio-ability-score font-serif text-4xl font-bold leading-none text-ink sm:text-5xl">{score}</p>
                      </div>
                      <span className="folio-ability-score rounded-lg border border-accent/50 bg-accent-soft px-2.5 py-1 text-lg font-semibold text-ink" title="Модификатор характеристики">
                        {formatModifier(modifier)}
                      </span>
                    </div>

                    <div
                      className={`mt-2 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                        saveProficient ? "bg-accent-soft text-accent" : "bg-panel text-muted"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className={`size-1.5 rounded-full ${saveProficient ? "bg-accent" : "bg-muted/55"}`} />
                        Спасбросок
                      </span>
                      <span className="font-semibold">
                        {formatModifier(saveModifier(character.abilities, character.saveProfs, ability.key, prof))}
                      </span>
                    </div>

                    {skills.length > 0 ? (
                      <ul className="mt-1.5 space-y-0.5 border-l-2 border-accent/20 pl-2">
                        {skills.map((skill) => {
                          const rank = character.skillProfs[skill.key] ?? 0;

                          return (
                            <li
                              key={skill.key}
                              className={`flex items-center justify-between rounded-md px-2 py-1 text-sm ${
                                rank > 0 ? "text-ink" : "text-muted"
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className={`size-1.5 shrink-0 rounded-full ${
                                    rank === 2
                                      ? "bg-accent ring-1 ring-accent/40"
                                      : rank === 1
                                        ? "bg-accent"
                                        : "bg-muted/55"
                                  }`}
                                />
                                <span className="truncate">{skill.label}</span>
                              </span>
                              <span className="ml-2 font-medium">
                                {formatModifier(skillModifier(character.abilities, character.skillProfs, skill.key, prof))}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted">
              Бонус навыка = модификатор характеристики + бонус владения. Экспертиза удваивает бонус владения.
            </p>
          </Block>

          <Block title="Бой" ornament="shield">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Хиты" value={`${character.hpCurrent} / ${character.hpMax}`} />
              <Stat label="Временные хиты" value={character.hpTemp} />
              <Stat label="КД" value={character.ac} />
              <Stat label="Скорость" value={`${character.speed} фт.`} />
              <Stat label="Инициатива" value={formatModifier(abilityModifier(character.abilities.dex))} />
              <Stat label="Пассивное восприятие" value={passivePerception(character.abilities, character.skillProfs, prof)} />
              <Stat label="Кости хитов" value={character.hitDice || "—"} />
              <Stat label="Тёмное зрение" value={character.darkvision ? `${character.darkvision} фт.` : "—"} />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {character.inspiration ? <Badge tone="accent">Вдохновение</Badge> : null}
              {character.exhaustion > 0 ? <Badge>Истощение: {character.exhaustion}</Badge> : null}
              {character.conditions.map((condition) => (
                <Badge key={condition}>{condition}</Badge>
              ))}
            </div>
          </Block>
        </>
      ) : character.kind === "PC" ? (
        <div className="flex items-start gap-3 rounded-2xl border border-dashed border-line bg-panel p-4 text-sm text-muted">
          <Shield className="mt-0.5 size-4 shrink-0 text-muted" />
          Характеристики, здоровье, снаряжение и заметки видит только владелец персонажа.
        </div>
      ) : null}

      <Block title="Атаки" ornament="shield">
        {character.attacks.length === 0 ? (
          <p className="text-sm text-muted">Нет атак.</p>
        ) : (
          <div className="space-y-2">
            {character.attacks.map((attack, index) => (
              <div
                key={index}
                className="grid gap-1 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm sm:grid-cols-[1.4fr_0.6fr_1fr_1.2fr]"
              >
                <span className="font-medium">{attack.name || "Без названия"}</span>
                <span className="text-accent">{attack.bonus}</span>
                <span className="text-ink">{attack.damage}</span>
                <span className="text-muted">{attack.notes}</span>
              </div>
            ))}
          </div>
        )}
      </Block>

      <Block title="Заклинания" ornament="moon">
        {character.spellAbility !== "none" ? (
          <p className="mb-3 text-sm text-muted">
            Сл спасброска: <span className="text-ink">{spellDc}</span>
            <span className="mx-2 text-muted">·</span>
            Бонус атаки: <span className="text-ink">{spellAttack === null ? "—" : formatModifier(spellAttack)}</span>
          </p>
        ) : null}

        {groupedSpells.length === 0 ? (
          <p className="text-sm text-muted">Нет заклинаний.</p>
        ) : (
          <div className="space-y-4">
            {groupedSpells.map((group) => (
              <div key={group.level}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                  {spellLevelLabel(group.level)}
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  {group.spells.map((spell, index) => {
                    const details = [spell.castingTime, spell.range, spell.components, spell.duration].filter(Boolean);

                    return (
                      <article key={index} className="rounded-xl border border-line bg-panel-2 p-3">
                        <p className="font-medium">
                          {spell.name || "Без названия"}
                          {spell.school ? <span className="font-normal text-muted"> · {spell.school}</span> : null}
                        </p>
                        {details.length > 0 ? (
                          <p className="mt-0.5 text-xs text-muted">{details.join(" · ")}</p>
                        ) : null}
                        {spell.description ? (
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                            {spell.description}
                          </p>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Block>

      {character.features || character.traits ? (
        <Block title="Умения и черты" ornament="star">
          <div className="space-y-4">
            {character.features ? <TextBlock text={character.features} /> : null}
            {character.traits ? <TextBlock text={character.traits} /> : null}
          </div>
        </Block>
      ) : null}

      {character.appearance || character.backstory ? (
        <Block title="Внешность и личные качества" ornament="star">
          <div className="space-y-4">
            {character.appearance ? <TextBlock text={character.appearance} /> : null}
            {character.backstory ? <TextBlock text={character.backstory} /> : null}
          </div>
        </Block>
      ) : null}

      {privateVisible ? (
        <Block title="Снаряжение" ornament="diamond">
          {character.equipment ? (
            <TextBlock text={character.equipment} />
          ) : (
            <p className="text-sm text-muted">Инвентарь пуст.</p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {COINS.filter((coin) => character.coins[coin.key] > 0).map((coin) => (
              <span key={coin.key} className="rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-sm">
                <span className="text-muted">{coin.title}: </span>
                {character.coins[coin.key]} {coin.label}
              </span>
            ))}
          </div>
        </Block>
      ) : null}

      {isOwner ? (
        <Block title="Заметки" ornament="quill">
          {character.notes ? (
            <TextBlock text={character.notes} />
          ) : (
            <p className="text-sm text-muted">Заметок пока нет.</p>
          )}
        </Block>
      ) : null}
    </div>
  );
}
