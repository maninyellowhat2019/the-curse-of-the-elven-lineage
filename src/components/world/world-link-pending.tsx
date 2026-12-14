"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";

/** A click must have visible feedback even before the server sends loading.tsx. */
export function WorldLinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <span role="status" className="inline-flex shrink-0 items-center gap-1 text-xs">
    <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" />
    <span className="sr-only">Загрузка…</span>
  </span>;
}
