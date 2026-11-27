export function SectionPlaceholder({
  title,
  description,
  planned,
}: {
  title: string;
  description: string;
  planned: string[];
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">{description}</p>
      </div>

      <div className="rounded-2xl border border-dashed border-line bg-panel/50 p-6">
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
