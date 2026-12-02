"use client";

import { Trash2 } from "lucide-react";

export function QuickDeleteButton() {
  return (
    <button
      type="submit"
      title="Удалить персонажа"
      aria-label="Удалить персонажа"
      onClick={(event) => {
        if (!window.confirm("Удалить персонажа? Действие необратимо.")) {
          event.preventDefault();
        }
      }}
      className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-zinc-500 transition hover:border-red-500/40 hover:text-red-300"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
