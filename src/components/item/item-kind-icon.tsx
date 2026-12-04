import { Backpack, Circle, FlaskConical, Gem, Hammer, Package, Scroll, Shield, Sword, Wand, Wand2 } from "lucide-react";
import type { ItemKind } from "@/lib/dnd";

const ICONS: Record<ItemKind, typeof Package> = {
  weapon: Sword,
  armor: Shield,
  shield: Shield,
  potion: FlaskConical,
  scroll: Scroll,
  ring: Circle,
  wand: Wand2,
  rod: Wand,
  staff: Wand,
  tool: Hammer,
  gear: Backpack,
  treasure: Gem,
  misc: Package,
};

export function ItemKindIcon({ kind, className }: { kind: ItemKind; className?: string }) {
  const Icon = ICONS[kind] ?? Package;

  return <Icon className={className} aria-hidden />;
}
