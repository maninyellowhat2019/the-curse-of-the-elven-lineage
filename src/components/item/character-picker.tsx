"use client";

import { useMemo, useState, type FocusEvent, type KeyboardEvent } from "react";
import { Check, Search, UserRound, X } from "lucide-react";

export type CharacterOption = { id: string; name: string; kind: "PC" | "NPC" };

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 py-2 pl-9 pr-9 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

export function CharacterPicker({
  value,
  options,
  onChange,
}: {
  value: string;
  options: CharacterOption[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((option) => option.id === value) ?? null;
  const display = selected ? selected.name : value ? "Недоступный персонаж" : "";
  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(
    () => (normalized ? options.filter((option) => option.name.toLowerCase().includes(normalized)) : options),
    [normalized, options],
  );

  function choose(id: string) {
    onChange(id);
    setQuery("");
    setOpen(false);
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setOpen(false);
      setQuery("");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Enter" && open && filtered[0]) {
      event.preventDefault();
      choose(filtered[0].id);
    }
  }

  return (
    <div className="relative" onBlur={handleBlur}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          value={open ? query : display}
          placeholder="Начните вводить имя персонажа"
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(event) => {
            setOpen(true);
            setQuery(event.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={inputClass}
        />
        {value ? (
          <button
            type="button"
            title="Убрать владельца"
            aria-label="Убрать владельца"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose("")}
            className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 transition hover:bg-panel hover:text-zinc-200"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-line bg-panel p-1 shadow-xl shadow-black/30"
        >
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose("")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-400 transition hover:bg-panel-2 hover:text-zinc-200"
          >
            <span className="flex-1">Без владельца</span>
            {!value ? <Check className="size-4 text-accent" /> : null}
          </button>

          {filtered.length === 0 ? (
            <p className="px-2.5 py-3 text-sm text-zinc-500">
              {options.length === 0 ? "В кампании пока нет доступных персонажей." : "Ничего не найдено."}
            </p>
          ) : (
            filtered.map((option) => (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={option.id === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-200 transition hover:bg-panel-2"
              >
                <UserRound className="size-4 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                <span className="shrink-0 rounded border border-line bg-panel-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-500">
                  {option.kind}
                </span>
                {option.id === value ? <Check className="size-4 shrink-0 text-accent" /> : null}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
