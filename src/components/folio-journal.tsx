import { Globe, Lock } from "lucide-react";
import { FolioMark } from "@/components/folio";

export function JournalRule({ kind }: { kind: "moon" | "quill" }) {
  return (
    <div aria-hidden="true" className="folio-journal-rule my-4 text-accent sm:my-5">
      <FolioMark kind={kind} className="size-6" />
    </div>
  );
}

const dateMonth = new Intl.DateTimeFormat("ru-RU", { month: "short", timeZone: "UTC" });

/** A decorative date block. The adjacent link still exposes the full meeting date. */
export function MeetingDateStamp({ value }: { value: string }) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return <span aria-hidden="true" className="folio-journal-date"><FolioMark kind="moon" className="size-8" /></span>;
  }
  return (
    <span aria-hidden="true" className="folio-journal-date">
      <span className="font-serif text-4xl font-semibold leading-none tabular-nums">{date.getUTCDate()}</span>
      <span className="text-[11px] font-medium uppercase tracking-wide text-accent">{dateMonth.format(date).replace(/\.$/, "")}</span>
      <span className="border-t border-line pt-1 text-[11px] tabular-nums text-muted">{date.getUTCFullYear()}</span>
    </span>
  );
}

export function NoteSeal({ isPublic }: { isPublic: boolean }) {
  return (
    <span className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium ${
      isPublic ? "border-accent-2/50 bg-accent-2/10 text-patina-ink" : "border-accent/40 bg-accent-soft text-accent"
    }`}>
      {isPublic ? <Globe aria-hidden="true" className="size-3.5 shrink-0" /> : <Lock aria-hidden="true" className="size-3.5 shrink-0" />}
      {isPublic ? "Публичная" : "Личная"}
    </span>
  );
}
