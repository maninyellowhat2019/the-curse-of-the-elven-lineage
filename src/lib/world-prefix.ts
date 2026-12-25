import { sql, type SQLWrapper } from "drizzle-orm";

// Keep the prefilter independent of the database locale. Non-Russian/Latin
// letters share a wildcard bucket. The Unicode tokenizer decides real matches.
export function titlePrefix(column: SQLWrapper) {
  return sql`regexp_replace(translate(left(btrim(${column}), 3),
    'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯKſ',
    'abcdefghijklmnopqrstuvwxyzабвгдеёжзийклмнопрстуфхцчшщъыьэюяks') collate "C",
    '[^a-zа-яё0-9]', '?', 'g')`;
}

export function textPrefixes(body: string) {
  const chars = Array.from(body);
  const keys = new Set<string>();
  for (let i = 0; i < chars.length; i++) {
    if (i && /[\p{L}\p{N}\p{M}_]/u.test(chars[i - 1])) continue;
    const prefix = chars.slice(i, i + 3).map(char => {
      const lower = char === "ſ" ? "s" : char.toLowerCase();
      return /^[a-zа-яё0-9]$/u.test(lower) ? lower : "?";
    }).join("");
    keys.add(prefix);
    // Two code points can occupy three UTF-16 units (e.g. a name with an emoji).
    if (prefix.includes("?")) keys.add(prefix.slice(0, 2));
  }
  return [...keys];
}
