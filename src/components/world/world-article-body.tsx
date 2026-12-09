import type { ReactNode } from "react";
import Link from "next/link";

type TitleOption = { id: string; title: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Текст статьи с автоссылками на другие статьи.
 * Совпадение точное, без учёта регистра, по границам слова; длинные названия важнее коротких.
 */
export function WorldArticleBody({
  body,
  titles,
  selfId,
}: {
  body: string;
  titles: TitleOption[];
  selfId: string;
}) {
  if (!body.trim()) {
    return <p className="text-sm text-zinc-500">Текст пока не заполнен.</p>;
  }

  const usable = titles
    .map((item) => ({ ...item, title: item.title.trim() }))
    .filter((item) => item.id !== selfId && item.title.length >= 3)
    .sort((first, second) => second.title.length - first.title.length);

  if (usable.length === 0) {
    return (
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
        {body}
      </p>
    );
  }

  const byTitle = new Map(usable.map((item) => [item.title.toLowerCase(), item.id]));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${usable.map((item) => escapeRegExp(item.title)).join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(body)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(body.slice(lastIndex, match.index));
    }

    const targetId = byTitle.get(match[0].toLowerCase());

    if (targetId) {
      nodes.push(
        <Link
          key={`link-${key++}`}
          href={`/world/${targetId}`}
          className="text-accent underline decoration-accent/30 underline-offset-2 transition hover:decoration-accent"
        >
          {match[0]}
        </Link>,
      );
    } else {
      nodes.push(match[0]);
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < body.length) {
    nodes.push(body.slice(lastIndex));
  }

  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
      {nodes}
    </p>
  );
}
