import { ChapterLabel } from "@/components/folio";

export function SectionPlaceholder({
  title,
  description,
  planned,
  chapterHref,
}: {
  title: string;
  description: string;
  planned: string[];
  chapterHref?: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        {chapterHref ? <ChapterLabel href={chapterHref} /> : null}
        <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">{description}</p>
      </div>

      <div className="rounded-2xl border border-dashed border-line bg-panel p-6">
        <p className="text-sm font-medium">Раздел в разработке</p>
        <p className="mt-1 text-sm text-zinc-400">Здесь появятся:</p>
        <ul className="mt-3 space-y-2 text-sm text-zinc-300">
          {planned.map((item) => (
            <li key={item} className="flex gap-2.5">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
