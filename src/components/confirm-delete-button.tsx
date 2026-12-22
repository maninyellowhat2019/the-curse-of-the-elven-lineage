"use client";

import {LoaderCircle} from "lucide-react";
import {useFormStatus} from "react-dom";
import type { ReactNode } from "react";

/** Кнопка удаления внутри form: спрашивает подтверждение и отменяет отправку при отказе. */
export function ConfirmDeleteButton({
  message,
  children,
  title,
  ariaLabel,
  className,
}: {
  message: string;
  children: ReactNode;
  title?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const {pending}=useFormStatus();
  return (
    <button
      type="submit" disabled={pending} aria-busy={pending}
      title={title}
      aria-label={ariaLabel}
      onClick={(event) => {
        if (!window.confirm(message)) {
          event.preventDefault();
        }
      }}
      className={
        className ??
        "rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-500/20"
      }
    >
      {pending?<span className="inline-flex items-center gap-1"><LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin"/><span className="sr-only">Удаляем…</span></span>:children}
    </button>
  );
}
