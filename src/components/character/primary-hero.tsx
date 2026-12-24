"use client";

import { useState, useTransition } from "react";
import { setActiveCharacterAction } from "@/lib/actions/characters";

export function PrimaryHero({id, name, active}: {id: string; name: string; active: boolean}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return <div>
    <label className="primary-choice24">
      <input type="checkbox" checked={active} disabled={pending}
        aria-label={(active ? "Основной герой" : "Сделать основным") + " · " + name}
        onChange={event => {
          const selected = event.currentTarget.checked;
          setError(false);
          start(async () => {
            try {
              const ok = await setActiveCharacterAction(id, selected);
              setError(!ok);
            } catch {
              setError(true);
            }
          });
        }}/>
      <span role="status">{pending ? "Сохраняем…" : active ? "Основной герой" : "Сделать основным"}</span>
    </label>
    {error && <p role="alert" className="text-sm text-red-900">Не удалось подтвердить выбор. Обновите список.</p>}
  </div>;
}
