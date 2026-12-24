export type Counter = {
  id: string;
  name: string;
  current: number;
  max: number | null;
  reset: "manual" | "short" | "long" | "any";
};
export const restoration = {
  manual: "Вручную", short: "Короткий отдых", long: "Длинный отдых", any: "Любой отдых",
} as const;

export function rested(counters: Counter[], kind: "short" | "long") {
  return counters.map(c => c.max !== null && (c.reset === "any" || c.reset === kind)
    ? {...c, current:c.max} : c);
}

// Legacy JSON values still stored on older rows. No longer part of the editor.
export type OpenField = "portrait" | "items" | "race" | "charClass" | "level" | "age";
