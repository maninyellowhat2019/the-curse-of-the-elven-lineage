"use client";

export function DeleteCharacterButton() {
  return (
    <button
      type="submit"
      onClick={(event) => {
        if (!window.confirm("Удалить персонажа? Действие необратимо.")) {
          event.preventDefault();
        }
      }}
      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-500/20"
    >
      Удалить персонажа
    </button>
  );
}
