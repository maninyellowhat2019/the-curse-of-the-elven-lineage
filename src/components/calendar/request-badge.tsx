import { CheckCircle2, Clock, Globe, Lock } from "lucide-react";
import type { RequestStatus } from "@/db/schema";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const done = status === "DONE";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
        done
          ? "border-accent-2/50 bg-accent-2/10 text-patina-ink"
          : "border-accent/40 bg-accent-soft text-accent"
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
      className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
        isPublic
          ? "border-accent-2/50 bg-accent-2/10 text-patina-ink"
          : "border-line bg-panel-2 text-muted"
      }`}
    >
      {isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
      {isPublic ? "Публичный" : "Личный"}
    </span>
  );
}
