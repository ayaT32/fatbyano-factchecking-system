/**
 * DEFAME's step texts (plan, analysis, verdict, pause reasoning) as formatted text (DECISIONS.md #42):
 * paragraphs, "- " lists, Markdown tables and **bold**, all as React elements (no HTML is
 * injected). Links become numbered citations [1], [2] that match the claim's Sources list, so
 * long web addresses and English source names don't break into the text. Each paragraph takes its
 * direction from its own language: Arabic right to left, English left to right. DEFAME's own
 * English words in an Arabic text (table headings, `misleading`, "High impact: yes") are shown in
 * Arabic. Only the presentation changes: the saved text is not altered.
 */
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n, type TKey } from "@/lib/i18n";
import type { Source } from "@/lib/factcheck/types";

/** Same URL, ignoring the scheme, "www." and a trailing slash (as DEFAME matches them). */
function urlKey(url: string) {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "");
}

const LABELS: Record<string, string> = {
  false: "false",
  altered: "altered",
  misleading: "misleading",
  "missing context": "missing_context",
  missing_context: "missing_context",
  true: "true",
  satire: "satire",
  "not enough information": "nei",
  nei: "nei",
};

// DEFAME's English words inside a translated text, in Arabic
const AR_WORDS: Record<string, string> = {
  part: "الجزء",
  "core?": "أساسي؟",
  finding: "النتيجة",
  "key evidence": "الأدلة الرئيسية",
  yes: "نعم",
  no: "لا",
  supported: "مدعوم",
  refuted: "مدحوض",
  unverified: "لم يُحسم",
};

interface Ctx {
  arabic: boolean;
  t: (key: TKey) => string;
  /** URL key → its number in the Sources list (1-based) */
  numbers: Map<string, number>;
}

export function RichText({
  text,
  sources = [],
  className,
}: {
  text: string;
  sources?: readonly Source[];
  className?: string;
}) {
  const { lang, t } = useI18n();
  const ctx: Ctx = {
    arabic: lang === "ar",
    t,
    numbers: new Map(sources.map((s, i) => [urlKey(s.url), i + 1])),
  };
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className={cn("min-w-0 space-y-3 [overflow-wrap:anywhere]", className)}>
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim());
        if (lines.length > 1 && lines.every((l) => l.trim().startsWith("|"))) {
          return <Table key={i} lines={lines} ctx={ctx} />;
        }
        if (lines.length > 0 && lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1.5 ps-5">
              {lines.map((l, j) => (
                <li key={j} dir="auto" className="text-start">
                  {inline(l.replace(/^\s*[-*•]\s+/, ""), ctx)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <div key={i} className="space-y-1">
            {lines.map((l, j) =>
              // DEFAME's action lines (search(...), geolocate(...)) are code: left to right
              /^\s*[a-z_]+\(.*\)\s*$/.test(l) ? (
                <p key={j} dir="ltr" className="text-left font-mono text-xs text-muted-foreground">
                  {l.trim()}
                </p>
              ) : (
                <p key={j} dir="auto" className="text-start">
                  {inline(l, ctx)}
                </p>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

function Table({ lines, ctx }: { lines: string[]; ctx: Ctx }) {
  const rows = lines
    .filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)) // the |---| separator
    .map((l) =>
      l
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  const [head, ...body] = rows;
  if (!head) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-start text-xs leading-6">
        <thead>
          <tr>
            {head.map((cell, i) => (
              <th key={i} className="border-b px-2 py-1 text-start font-semibold" dir="auto">
                {inline(cell, ctx)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, i) => (
            <tr key={i} className="border-b last:border-0 align-top">
              {row.map((cell, j) => (
                <td key={j} className="px-2 py-1" dir="auto">
                  {inline(cell, ctx)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const INLINE =
  /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(<?(https?:\/\/[^)\s>]+)>?\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"،؛])/g;

function inline(text: string, ctx: Ctx): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  const source = ctx.arabic ? arabicWords(text, ctx) : text;
  const re = new RegExp(INLINE.source, "g"); // its own pattern: bold text is rendered recursively
  while ((m = re.exec(source))) {
    out.push(source.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={m.index}>{inline(m[1], ctx)}</strong>);
    else if (m[2] !== undefined) out.push(code(m[2], m.index, ctx));
    else out.push(<Citation key={m.index} href={(m[4] ?? m[5])!} label={m[3]} ctx={ctx} />);
    last = m.index + m[0].length;
  }
  out.push(source.slice(last));
  return out;
}

/** `misleading` → the label's name; other code stays code, left to right. */
function code(value: string, key: number, ctx: Ctx) {
  const label = LABELS[value.trim().toLowerCase()];
  if (label) return <strong key={key}>{ctx.t(`v.${label}` as TKey)}</strong>;
  return (
    <code key={key} dir="ltr" className="rounded bg-muted px-1 font-mono text-[0.85em]">
      {value}
    </code>
  );
}

function arabicWords(text: string, ctx: Ctx) {
  const word = text.trim().toLowerCase();
  if (AR_WORDS[word]) return text.replace(text.trim(), AR_WORDS[word]);
  return text
    .replace(/High impact:\s*(yes|no)\b/gi, (_, v: string) =>
      v.toLowerCase() === "yes" ? "أثر مرتفع: نعم" : "أثر مرتفع: لا",
    )
    .replace(/\b(Decision|Verdict):/g, ctx.arabic ? "القرار:" : "$1:");
}

function Citation({ href, label, ctx }: { href: string; label?: string | undefined; ctx: Ctx }) {
  const n = ctx.numbers.get(urlKey(href));
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={label ?? href}
      aria-label={label ?? href}
      className="mx-0.5 inline-flex items-center align-baseline text-[0.8em] font-semibold text-primary no-underline hover:underline"
    >
      {n !== undefined ? <bdi>[{n}]</bdi> : <ExternalLink className="size-3" />}
    </a>
  );
}
