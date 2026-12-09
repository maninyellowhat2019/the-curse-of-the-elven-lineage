import { SECTIONS, type FolioMarkKind } from "@/lib/sections";

/** Decorative line engraving; navigation and headings retain visible text labels. */
export function FolioMark({ kind, className = "size-5" }: { kind: FolioMarkKind; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`folio-mark shrink-0 ${className}`}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "star" ? (
        <>
          <circle cx="16" cy="16" r="10.5" opacity=".55" />
          <path d="M16 2.5 18.5 13.5 29.5 16 18.5 18.5 16 29.5 13.5 18.5 2.5 16 13.5 13.5Z" />
          <path d="m7 7 3 3m12 12 3 3M25 7l-3 3M10 22l-3 3" opacity=".75" />
        </>
      ) : kind === "diamond" ? (
        <>
          <path d="M16 2.5 28 16 16 29.5 4 16Z M16 8 22.5 16 16 24 9.5 16Z M4 16h24M16 2.5v27" />
          <path d="M3 5h4M5 3v4M25 27h4M27 25v4" opacity=".65" />
        </>
      ) : kind === "compass" ? (
        <>
          <circle cx="16" cy="16" r="12" />
          <circle cx="16" cy="16" r="8.5" opacity=".6" />
          <path d="m16 2 2 12 12 2-12 2-2 12-2-12-12-2 12-2Z" />
          <path d="m9 9 2 2m10 10 2 2M23 9l-2 2M11 21l-2 2" />
        </>
      ) : kind === "quill" ? (
        <>
          <path d="M5 28C12 22 17 14 26 5M10 23C6 13 14 5 27 3c0 12-6 21-17 20Z" />
          <path d="m11 15 5 2 1-7m1 4 5-1M4 29h15" />
        </>
      ) : kind === "moon" ? (
        <>
          <path d="M23 3.7A13 13 0 1 0 27.5 24 12.5 12.5 0 0 1 23 3.7Z" />
          <path d="M24 7v7m-3.5-3.5h7M29 17v4m-2-2h4" />
          <path d="M9 10a9 9 0 0 0 1 13" opacity=".55" />
        </>
      ) : (
        <>
          <path d="M16 3 27 7v8c0 7-5 11-11 14C10 26 5 22 5 15V7Z" />
          <path d="M16 7 23 10v5c0 5-3 8-7 11-4-3-7-6-7-11v-5Z" opacity=".65" />
          <path d="M16 10v12M11 14h10m-9 5 4 3 4-3" />
        </>
      )}
    </svg>
  );
}

/** Botanical engraving: the full leaf wreath and its small-size variant share one silhouette. */
const EMBLEM_LEAVES = [
  "M31 30Q24 20 30 16Q38 22 31 30Z",
  "M26 39Q32 26 43 27Q39 36 26 39Z",
  "M22 48Q9 40 14 30Q24 33 22 48Z",
  "M20 56Q24 42 36 43Q34 52 20 56Z",
  "M22 67Q8 62 8 51Q19 51 22 67Z",
  "M27 80Q16 68 23 59Q31 67 27 80Z",
  "M30 84Q15 84 11 73Q25 72 30 84Z",
  "M38 92Q31 79 38 71Q45 80 38 92Z",
  "M44 97Q32 101 23 92Q34 87 44 97Z",
  "M49 99Q43 88 48 82Q56 90 49 99Z",
];

const COMPACT_EMBLEM_LEAVES = [0, 2, 3, 4, 6, 8].map((index) => EMBLEM_LEAVES[index]);

/** Moon, botanical branches, broken celestial ring and guiding star; decorative only. */
export function CampaignEmblem({
  className = "size-12",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const gold = "var(--folio-gilding, currentColor)";
  const leaf = "var(--folio-emblem-leaf, currentColor)";

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
      viewBox="0 0 120 124"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g stroke={gold} strokeWidth={compact ? 2 : 0.85}>
        <path d="M15 49A47 47 0 0 1 46 12 M74 12A47 47 0 0 1 105 49 M15 71A47 47 0 0 0 35 97 M105 71A47 47 0 0 1 85 97" />
        {!compact && (
          <>
            <path d="M20 45A43 43 0 0 1 46 16 M74 16A43 43 0 0 1 100 45" opacity=".6" />
            <circle cx="15" cy="54" r="1.3" />
            <circle cx="105" cy="54" r="1.3" />
            <circle cx="60" cy="29" r="1" />
          </>
        )}
      </g>
      <path d="M60 1 62 12 68 8 64 14 76 16 64 18 68 24 62 20 60 31 58 20 52 24 56 18 44 16 56 14 52 8 58 12Z" fill={gold} />
      <path d="M72 35C51 26 33 42 33 61C33 82 55 95 74 85C83 81 89 75 92 67C78 83 58 79 51 65C43 50 55 35 72 35Z" fill={gold} />
      {[false, true].map((mirrored) => (
        <g
          key={mirrored ? "right" : "left"}
          transform={mirrored ? "translate(120 0) scale(-1 1)" : undefined}
          stroke={leaf}
          strokeWidth={compact ? 2.4 : 1.15}
        >
          <path d="M60 106C47 93 29 90 23 72C15 53 21 38 32 27" />
          <g fill={leaf} fillOpacity={compact ? 0.8 : 0.22}>
            {(compact ? COMPACT_EMBLEM_LEAVES : EMBLEM_LEAVES).map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          {!compact && (
            <>
              <path d="M60 106Q51 103 41 104L34 104 M23 62Q30 57 32 51" />
              <path d="M32 51Q28 45 33 43Q38 47 32 51Z" fill={gold} fillOpacity=".6" stroke={gold} />
            </>
          )}
        </g>
      ))}
      <path d="M60 100Q54 93 60 87Q66 93 60 100Z M60 105V110" fill={gold} stroke={gold} strokeWidth={compact ? 1.8 : 0.8} />
      <path d="M60 110 62 114 66 116 62 118 60 123 58 118 54 116 58 114Z" fill={gold} />
    </svg>
  );
}

export function ChapterLabel({ href }: { href: string }) {
  const chapter = SECTIONS.find((section) => section.href === href);
  if (!chapter) return null;

  return (
    <p className="folio-chapter-label mb-1.5">
      <FolioMark kind={chapter.ornament} className="size-5" />
      <span>Глава {chapter.chapter}</span>
    </p>
  );
}
