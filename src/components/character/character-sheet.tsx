
import type { ReactNode } from "react";
import { EyeOff } from "lucide-react";
import type { Character } from "@/db/schema";
import { FolioMark } from "@/components/folio";
import Link from "@/components/navigation-progress";
import type { FolioMarkKind } from "@/lib/sections";
import {
  ABILITIES,
  COINS,
  SKILLS,
  abilityModifier,
  formatModifier,
  proficiencyBonus,
  saveModifier,
  skillModifier,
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
    <details className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <summary className="cursor-pointer folio-section-title mb-3 font-serif text-xl font-semibold uppercase tracking-wider text-ink"><FolioMark kind={ornament} className="size-5 text-accent" /><span>{title}</span></summary>
      {children}
    </details>
  );
}

function TextBlock({ text }: { text: string }) {
  return <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{text}</p>;
}

export function CharacterSheet({character, onCheck}:{character:Character; onCheck:()=>void}){

  const prof = proficiencyBonus(character.level);
  const meta = [
    character.race,
    character.charClass ? `${character.charClass}${character.level ? `, ${character.level} ур.` : ""}` : "",
    character.subclass,
    character.background,
  ].filter(Boolean);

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
              {character.kind === "PC" ? (
                <Badge>Опыт: {character.experience}</Badge>
              ) : null}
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

          <Block title="Характеристики и навыки">
            <button type="button" className="btn24 mb-3" onClick={onCheck}>Проверка</button>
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
                                <span className="min-w-0">{skill.label}</span>
                              </span>
                              <span className="ml-2 shrink-0 font-medium">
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
              Бонус навыка = модификатор характеристики + бонус мастерства. Экспертиза удваивает бонус мастерства.
            </p>
          </Block>

      <Block title="Атаки" ornament="shield">
        {character.attacks.length === 0 ? (
          <Link className="row24" href={`/characters/${character.id}/edit?step=3`}>Добавить атаку →</Link>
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

        <Block title="Заметки" ornament="quill">
          {character.notes ? (
            <TextBlock text={character.notes} />
          ) : (
            <p className="text-sm text-muted">Заметок пока нет.</p>
          )}
        </Block>
    </div>
  );
}
