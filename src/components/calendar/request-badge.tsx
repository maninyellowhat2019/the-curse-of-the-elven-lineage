import { CheckCircle2, Clock, Globe, Lock } from "lucide-react";
import type { RequestStatus } from "@/db/schema";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const done = status === "DONE";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
        done
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-amber-500/30 bg-amber-500/10 text-amber-200"
      }`}
    >
      {done ? <CheckCircle2 className="size-3" /> : <Clock className="size-3" />}
      {done ? "Выполнен" : "Ожидает ответа"}
    </span>
  );
}

export function RequestVisibilityBadge({ isPublic }: { isPublic: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
        isPublic
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-line bg-panel-2 text-zinc-400"
      }`}
    >
      {isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
      {isPublic ? "Публичный" : "Личный"}
    </span>
  );
}
