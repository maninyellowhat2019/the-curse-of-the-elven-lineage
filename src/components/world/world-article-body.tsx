import Link from "@/components/navigation-progress";
import { tokenizeExplicitWorldText } from "@/lib/world-text";

export function WorldArticleBody({ body, titles, selfId, links }: { body: string; titles: { id: string; title: string }[]; selfId: string; links:Record<string,string> }) {
  if (!body.trim()) return <p className="text-sm text-muted">Текст пока не заполнен.</p>;
  return <p className="folio-journal-prose whitespace-pre-wrap break-words text-base leading-[1.85] text-ink">
    {tokenizeExplicitWorldText(body, titles, selfId, links).map((part, index) => part.targetId ? <Link prefetch={false} key={index} href={`/world/${part.targetId}`} className="text-accent underline decoration-accent/50 underline-offset-2 transition hover:decoration-accent">{part.text}</Link> : part.text)}
  </p>;
}
