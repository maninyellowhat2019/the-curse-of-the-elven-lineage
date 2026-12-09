type TitleOption = { id: string; title: string };
export type WorldTextPart = { text: string; targetId?: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Only pass visible titles. Ambiguous names and self references remain plain text. */
export function tokenizeWorldText(body: string, titles: TitleOption[], selfId: string): WorldTextPart[] {
  const byTitle = new Map<string, { title: string; targetId?: string }>();
  for (const item of titles) {
    const title = item.title.trim();
    if (title.length < 3) continue;
    const key = title.toLowerCase();
    const previous = byTitle.get(key);
    if (previous) previous.targetId = undefined;
    else byTitle.set(key, { title, targetId: item.id === selfId ? undefined : item.id });
  }
  const alternatives = [...byTitle.values()].sort((a, b) => b.title.length - a.title.length);
  if (!alternatives.length) return [{ text: body }];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${alternatives.map((item) => escapeRegExp(item.title)).join("|")})(?![\\p{L}\\p{N}\\p{M}_])`, "giu");
  const parts: WorldTextPart[] = [];
  let last = 0;
  for (const match of body.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: body.slice(last, index) });
    parts.push({ text: match[0], targetId: byTitle.get(match[0].toLowerCase())?.targetId });
    last = index + match[0].length;
  }
  if (last < body.length) parts.push({ text: body.slice(last) });
  return parts;
}
