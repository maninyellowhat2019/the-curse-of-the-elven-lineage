import {
  BookMarked,
  Building2,
  Eye,
  FilePen,
  Globe2,
  Landmark,
  Lock,
  MapPin,
  PawPrint,
  ScrollText,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { WorldArticleType, WorldVisibility } from "@/db/schema";
import { WORLD_TYPE_LABEL, WORLD_VISIBILITY_LABEL } from "@/lib/world-meta";

const TYPE_ICON: Record<WorldArticleType, LucideIcon> = {
  RACE: Globe2,
  STATE: Landmark,
  SETTLEMENT: Building2,
  LOCATION: MapPin,
  DEITY: Sparkles,
  HISTORY: ScrollText,
  LEGEND: BookMarked,
  CHARACTER: UserRound,
  BESTIARY: PawPrint,
};

export function WorldTypeIcon({
  type,
  className,
}: {
  type: WorldArticleType;
  className?: string;
}) {
  const Icon = TYPE_ICON[type];

  return <Icon className={className ?? "size-3"} />;
}

export function WorldTypeBadge({ type }: { type: WorldArticleType }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-line bg-panel-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-300">
      <WorldTypeIcon type={type} />
      {WORLD_TYPE_LABEL[type]}
    </span>
  );
}

export function WorldVisibilityBadge({ visibility }: { visibility: WorldVisibility }) {
  const styles: Record<WorldVisibility, string> = {
    PUBLIC: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    DRAFT: "border-amber-500/30 bg-amber-500/10 text-amber-200",
    SECRET: "border-red-500/30 bg-red-500/10 text-red-300",
  };

  const Icon = visibility === "PUBLIC" ? Eye : visibility === "DRAFT" ? FilePen : Lock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${styles[visibility]}`}
    >
      <Icon className="size-3" />
      {WORLD_VISIBILITY_LABEL[visibility]}
    </span>
  );
}
