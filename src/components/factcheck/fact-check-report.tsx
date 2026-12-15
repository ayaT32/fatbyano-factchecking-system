/**
 * The fact-check report page (DECISIONS.md #35): the saved results laid out like a published
 * fact-check, in ten sections. It only arranges what DEFAME and the fact-checker saved; it adds
 * no facts and changes no wording. Sections without data are left out. "Download PDF" prints
 * this page (the app shell and the buttons are hidden in print).
 */
import { Fragment, type ReactNode } from "react";
import { AlertTriangle, ExternalLink, MapPin, Printer, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerdictBadge, verdictColor } from "@/components/verdict-badge";
import { cn } from "@/lib/utils";
import { useI18n, type TKey } from "@/lib/i18n";
import { CLAIM_TYPE_NAMES, STEP_NAMES, modeName } from "@/lib/factcheck/names";
import { platformOf, urlKey } from "@/lib/factcheck/report";
import type { ClaimPart, FactCheckRun, Source, StepSummary } from "@/lib/factcheck/types";

type Lang = "ar" | "en";

/** Plain text with DEFAME's light Markdown: paragraphs, "- " lists, **bold**, [links](url) and
 * bare URLs, all as React elements (no HTML is injected). */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className={cn("space-y-3", className)}>
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1.5 ps-5">
              {lines.map((l, j) => (
                <li key={j} dir="auto">
                  {inline(l.replace(/^\s*[-*•]\s+/, ""))}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} dir="auto" className="whitespace-pre-line">
            {inline(block)}
          </p>
        );
      })}
    </div>
  );
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re =
    /\*\*([^*]+)\*\*|\[([^\]]+)\]\(<?(https?:\/\/[^)\s>]+)>?\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"،])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={m.index}>{m[1]}</strong>);
    else {
      const href = m[3] ?? m[4]!;
      out.push(
        <a
          key={m.index}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="break-words text-primary underline underline-offset-2"
        >
          {m[2] ?? href}
        </a>,
      );
    }
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function Section({
  n,
  id,
  title,
  children,
}: {
  n: number;
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="report-section scroll-mt-20">
      <h2
        id={`${id}-title`}
        className="mb-4 flex items-baseline gap-3 border-b border-ink/15 pb-2 text-xl font-bold text-ink"
      >
        <span
          className="font-sans text-sm font-semibold tabular-nums text-gold-ink"
          aria-hidden="true"
        >
          {String(n).padStart(2, "0")}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const FINDING_STYLE: Record<ClaimPart["finding"], string> = {
  supported: "bg-verdict-true/10 text-verdict-true ring-verdict-true/30",
  refuted: "bg-verdict-false/10 text-verdict-false ring-verdict-false/30",
  unverified: "bg-muted text-muted-foreground ring-border",
};

function findingName(f: ClaimPart["finding"], c: (ar: string, en: string) => string) {
  return f === "supported"
    ? c("مدعوم", "Supported")
    : f === "refuted"
      ? c("مدحوض", "Refuted")
      : c("غير محسوم", "Unverified");
}

const REVIEW_STATUS: Record<string, { ar: string; en: string }> = {
  approved: { ar: "معتمد", en: "Approved" },
  incomplete: { ar: "ناقص", en: "Incomplete" },
  misleading: { ar: "مضلل", en: "Misleading" },
  flagged: { ar: "عليه ملاحظات", en: "Flagged" },
  not_reviewed: { ar: "لم يُراجع", en: "Not reviewed" },
};

const PRECISION: Record<string, { ar: string; en: string }> = {
  exact: { ar: "دقيق", en: "Exact" },
  approximate: { ar: "تقريبي (على مستوى الدولة)", en: "Approximate (country level)" },
  inconclusive: { ar: "غير حاسم", en: "Inconclusive" },
  unavailable: { ar: "غير متاح", en: "Unavailable" },
};

export function FactCheckReport({ run }: { run: FactCheckRun }) {
  const { t, lang: uiLang } = useI18n();
  const lang: Lang = uiLang === "ar" ? "ar" : "en";
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const verdict = run.finalVerdict ?? run.agentVerdict;
  const verdictName = verdict ? t(`v.${verdict}` as TKey) : undefined;
  const claimText = run.claim.text || c("ادعاء مصوّر", "Image claim");
  const date = new Date(run.finishedAt ?? run.createdAt).toLocaleDateString(
    lang === "ar" ? "ar" : "en-GB",
    { day: "numeric", month: "long", year: "numeric" },
  );

  // Sources are numbered once; sub-claims and sections point to these numbers
  const sourceNo = new Map(run.sources.map((s, i) => [urlKey(s.url), i + 1]));
  const coreParts = run.claimParts.filter((p) => p.core);
  const reviewNotes = (
    [
      ["plan", run.plan],
      ["analysis", run.analysis],
      ["verdict", run.verdictStep],
    ] as [keyof typeof STEP_NAMES, StepSummary | undefined][]
  ).filter(([, s]) => s?.reviewStatus || s?.reviewIssues);
  const humanNotes = run.decisions.filter((d) => d.reason || d.feedback);
  const hasReview = reviewNotes.length > 0 || humanNotes.length > 0 || !!run.geolocation;
  const platform = run.claim.sourceUrl ? platformOf(run.claim.sourceUrl) : undefined;

  let n = 0;
  const next = () => ++n;

  return (
    <article
      className="fact-check-report mx-auto max-w-3xl px-4 py-8 text-[15px] leading-8 text-foreground sm:px-6 md:py-12"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <div className="no-print mb-6 flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer />
          {c("تنزيل PDF / طباعة", "Download PDF / Print")}
        </Button>
      </div>

      {/* 1. Headline and metadata */}
      <header className="mb-10 border-b-4 border-ink pb-6">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold-ink">
          {c("تقرير تحقق", "Fact-check report")}
        </p>
        <h1
          className="text-2xl font-bold leading-[1.6] text-ink sm:text-3xl sm:leading-[1.5]"
          dir="auto"
        >
          {verdictName && (
            <span style={{ color: verdictColor[verdict!] }}>
              {verdictName}
              {lang === "ar" ? "، " : ": "}
            </span>
          )}
          {claimText}
        </h1>
        <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <div className="flex gap-1.5">
            <dt>{c("التاريخ:", "Date:")}</dt>
            <dd className="text-foreground">{date}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>{c("نوع الادعاء:", "Claim type:")}</dt>
            <dd className="text-foreground">{CLAIM_TYPE_NAMES[run.claimType][lang]}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>{c("المراجعة:", "Review mode:")}</dt>
            <dd className="text-foreground">{modeName(run.mode, lang)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>{c("رقم الفحص:", "Check ID:")}</dt>
            <dd className="font-mono text-xs leading-6 text-foreground" dir="ltr">
              {run.id.slice(0, 8)}
            </dd>
          </div>
        </dl>
      </header>

      <div className="space-y-12">
        {/* 2. The original claim */}
        <Section n={next()} id="claim" title={c("الادعاء", "The claim")}>
          {run.claim.text && (
            <blockquote
              className="border-s-4 border-gold bg-muted/40 px-5 py-4 text-lg leading-9"
              dir="auto"
            >
              {run.claim.text}
            </blockquote>
          )}
          {run.claim.imageUrl && (
            <figure className="mt-4">
              <img
                src={run.claim.imageUrl}
                alt={c("الصورة المرفقة بالادعاء", "The claim's image")}
                className="max-h-[28rem] w-auto max-w-full rounded-lg border object-contain"
              />
              <figcaption className="mt-2 text-xs text-muted-foreground">
                {c("الصورة كما أُرفقت بالادعاء", "The image as submitted with the claim")}
              </figcaption>
            </figure>
          )}
        </Section>

        {/* 3. Claim source and platform */}
        {run.claim.sourceUrl && (
          <Section n={next()} id="source" title={c("مصدر الادعاء", "Where the claim appeared")}>
            <dl className="grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
              {platform && (
                <>
                  <dt className="text-muted-foreground">{c("المنصة", "Platform")}</dt>
                  <dd className="font-medium">{platform}</dd>
                </>
              )}
              <dt className="text-muted-foreground">{c("الرابط", "Link")}</dt>
              <dd>
                <a
                  href={run.claim.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 break-all text-primary underline underline-offset-2"
                  dir="ltr"
                >
                  {run.claim.sourceUrl}
                  <ExternalLink className="no-print size-3.5 shrink-0" />
                </a>
              </dd>
            </dl>
          </Section>
        )}

        {/* 4. Claim summary: the core part(s) of the Judge's table */}
        {coreParts.length > 0 && (
          <Section n={next()} id="summary" title={c("خلاصة الادعاء", "Claim summary")}>
            <p className="mb-2 text-sm text-muted-foreground">
              {c("جوهر ما يقوله الادعاء:", "What the claim essentially says:")}
            </p>
            <ul className="space-y-2">
              {coreParts.map((p) => (
                <li key={p.part} className="font-medium" dir="auto">
                  {p.part}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* 5. Verification result and verdict */}
        <Section n={next()} id="verdict" title={c("نتيجة التحقق", "Verification result")}>
          <div className="rounded-xl border-2 border-ink/80 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted-foreground">{c("الحكم", "Verdict")}</span>
              {verdict ? (
                <VerdictBadge verdict={verdict} className="px-4 py-1.5 text-base" />
              ) : (
                <span className="font-medium">{c("لم يصدر حكم بعد", "No verdict yet")}</span>
              )}
              {run.confidence !== undefined && (
                <span className="text-sm text-muted-foreground">
                  {c("الثقة", "Confidence")}{" "}
                  <strong className="text-foreground tabular-nums">{run.confidence}%</strong>
                </span>
              )}
            </div>
            {(run.agentVerdict || run.reviewerVerdict) && (
              <dl className="mt-4 grid gap-2 border-t pt-4 text-sm sm:grid-cols-2">
                {run.agentVerdict && (
                  <div className="flex items-center gap-2">
                    <dt className="text-muted-foreground">{c("حكم الوكيل", "Agent's verdict")}</dt>
                    <dd>
                      <VerdictBadge verdict={run.agentVerdict} />
                    </dd>
                  </div>
                )}
                {run.reviewerVerdict && (
                  <div className="flex items-center gap-2">
                    <dt className="text-muted-foreground">
                      {c("حكم المراجع", "Reviewer's verdict")}
                    </dt>
                    <dd>
                      <VerdictBadge verdict={run.reviewerVerdict} />
                    </dd>
                  </div>
                )}
              </dl>
            )}
            {run.settledBy && (
              <p className="mt-3 text-sm text-muted-foreground">
                {run.settledBy === "human"
                  ? c("حسم الحكم مدقق بشري.", "A human fact-checker settled the verdict.")
                  : run.settledBy === "agent"
                    ? c(
                        "حكم الوكيل نهائي (المراجع متوقف).",
                        "The agent's verdict is final (Reviewer off).",
                      )
                    : c("اتفق الوكيل والمراجع على الحكم.", "The agent and the Reviewer agreed.")}
              </p>
            )}
          </div>
          {run.highImpact && (
            <p
              className="mt-4 flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm leading-7"
              dir="auto"
            >
              <ShieldAlert className="mt-1 size-4 shrink-0 text-destructive" />
              <span>
                <strong>{c("ادعاء صحي عالي الأثر", "High-impact health claim")}</strong>
                {run.highImpactReason && (
                  <>
                    : <bdi>{run.highImpactReason}</bdi>
                  </>
                )}
                . {c("أُحيل إلى مراجعة بشرية.", "Escalated for human review.")}
              </span>
            </p>
          )}
          {run.needsHumanReview && (
            <p className="mt-4 flex gap-2 rounded-lg border border-verdict-missing-context/40 bg-verdict-missing-context/10 p-3 text-sm leading-7">
              <AlertTriangle className="mt-1 size-4 shrink-0" />
              {c(
                "يحتاج إلى مراجعة بشرية: لم يصل النظام إلى نتيجة، والقرار للمدقق.",
                "Needs human review: the system reached no conclusion; a fact-checker decides.",
              )}
            </p>
          )}
        </Section>

        {/* 6. Investigation: the analysis and each sub-claim with its finding */}
        {(run.analysis?.summary || run.claimParts.length > 0) && (
          <Section n={next()} id="investigation" title={c("التحقق", "Investigation")}>
            {run.claimParts.length > 0 && (
              <ol className="mb-6 space-y-4">
                {run.claimParts.map((p, i) => {
                  const refs = p.urls
                    .map((u) => sourceNo.get(urlKey(u)))
                    .filter((x): x is number => !!x);
                  return (
                    <li key={i} className="rounded-lg border bg-card p-4">
                      <div className="flex flex-wrap items-start gap-3">
                        <span className="font-sans text-sm font-bold tabular-nums text-gold-ink">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <p className="min-w-0 flex-1 font-medium leading-7" dir="auto">
                          {p.part}
                          {p.core && (
                            <span className="ms-2 inline-block rounded bg-ink/10 px-1.5 py-0.5 align-middle text-[11px] font-semibold text-ink">
                              {c("الجوهر", "Core")}
                            </span>
                          )}
                        </p>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1",
                            FINDING_STYLE[p.finding],
                          )}
                        >
                          {findingName(p.finding, c)}
                        </span>
                      </div>
                      {refs.length > 0 && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {c("المصادر: ", "Sources: ")}
                          {refs.map((r, j) => (
                            <Fragment key={r}>
                              {j > 0 && "، "}
                              <a href={`#source-${r}`} className="text-primary underline">
                                [{r}]
                              </a>
                            </Fragment>
                          ))}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {run.analysis?.summary && (
              <>
                <h3 className="mb-2 text-base font-bold">{c("التحليل", "Analysis")}</h3>
                <RichText text={run.analysis.summary} />
              </>
            )}
          </Section>
        )}

        {/* 7. Review notes and geolocation evidence */}
        {hasReview && (
          <Section n={next()} id="review" title={c("ملاحظات المراجعة", "Review notes")}>
            <div className="space-y-5">
              {reviewNotes.length > 0 && (
                <ul className="space-y-3">
                  {reviewNotes.map(([step, s]) => (
                    <li key={step} className="border-s-2 border-primary/40 ps-4">
                      <p className="text-sm font-semibold">
                        {STEP_NAMES[step][lang]}
                        {s?.reviewStatus && (
                          <span className="ms-2 font-normal text-muted-foreground">
                            · {REVIEW_STATUS[s.reviewStatus]?.[lang] ?? s.reviewStatus}
                          </span>
                        )}
                      </p>
                      {s?.reviewIssues && (
                        <RichText text={s.reviewIssues} className="mt-1 text-sm leading-7" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {humanNotes.length > 0 && (
                <div>
                  <h3 className="mb-2 text-base font-bold">
                    {c("قرارات المدقق", "The fact-checker's decisions")}
                  </h3>
                  <ul className="space-y-2 text-sm leading-7">
                    {humanNotes.map((d, i) => (
                      <li key={i} className="flex flex-wrap items-start gap-2" dir="auto">
                        {d.label && <VerdictBadge verdict={d.label} />}
                        <span>{d.reason ?? d.feedback}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {run.geolocation && (
                <div className="rounded-lg border bg-card p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-base font-bold">
                    <MapPin className="size-4 text-ink" />
                    {c("تحديد الموقع", "Geolocation")}
                  </h3>
                  <dl className="grid gap-1.5 text-sm sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{c("الدقة", "Precision")}</dt>
                    <dd className="font-medium">{PRECISION[run.geolocation.precision]?.[lang]}</dd>
                    {run.geolocation.mostLikelyLocation && (
                      <>
                        <dt className="text-muted-foreground">
                          {c("الموقع الأرجح", "Most likely place")}
                        </dt>
                        <dd>{run.geolocation.mostLikelyLocation}</dd>
                      </>
                    )}
                    {run.geolocation.topLocations.length > 1 && (
                      <>
                        <dt className="text-muted-foreground">
                          {c("احتمالات أخرى", "Other candidates")}
                        </dt>
                        <dd>
                          {run.geolocation.topLocations.slice(1).join(lang === "ar" ? "، " : ", ")}
                        </dd>
                      </>
                    )}
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {c(
                      "تقدير آلي على مستوى الدولة، وليس إحداثيات مؤكدة.",
                      "An automated country-level estimate, not confirmed coordinates.",
                    )}
                  </p>
                </div>
              )}
            </div>
          </Section>
        )}

        {/* 8. Sources */}
        {run.sources.length > 0 && (
          <Section n={next()} id="sources" title={c("المصادر", "Sources")}>
            <ol className="space-y-3">
              {run.sources.map((s, i) => (
                <SourceItem key={s.url + i} source={s} n={i + 1} lang={lang} />
              ))}
            </ol>
          </Section>
        )}

        {/* 9. Conclusion */}
        {run.verdictStep?.summary && (
          <Section n={next()} id="conclusion" title={c("الخلاصة", "Conclusion")}>
            <RichText text={run.verdictStep.summary} className="text-base leading-8" />
          </Section>
        )}
      </div>

      {/* 10. Editorial review disclaimer */}
      <footer className="mt-14 border-t-2 border-ink/20 pt-5 text-sm leading-7 text-muted-foreground">
        <p className="font-semibold text-foreground">{c("ملاحظة تحريرية", "Editorial note")}</p>
        <p>
          {c(
            "أُعدّ هذا التقرير بمساعدة نظام آلي للتحقق. النتائج الآلية أدلة مساندة وليست حكمًا نهائيًا، ويجب أن يراجع مدقق بشري الحكم ومصادره قبل النشر.",
            "This report was prepared with the help of an automated fact-checking system. Automated results are supporting evidence, not a final ruling; a human fact-checker must review the verdict and its sources before publication.",
          )}
        </p>
      </footer>
    </article>
  );
}

function SourceItem({ source, n, lang }: { source: Source; n: number; lang: Lang }) {
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const stance =
    source.stance === "refutes"
      ? c("ينفي", "Refutes")
      : source.stance === "supports"
        ? c("يؤيد", "Supports")
        : source.stance
          ? c("سياق", "Context")
          : undefined;
  const details = [
    source.publisher,
    source.publishedOn,
    stance,
    source.credibility !== undefined
      ? `${c("الموثوقية", "Credibility")} ${Math.round(source.credibility * 100)}%`
      : undefined,
    source.snippetOnly ? c("من المقتطف فقط", "Snippet only") : undefined,
    source.seenOnly
      ? c("الصورة ظهرت هنا، لم تُقرأ الصفحة", "Image seen here, page not read")
      : undefined,
  ].filter(Boolean);
  return (
    <li id={`source-${n}`} className="report-source flex gap-3 scroll-mt-20">
      <span className="w-7 shrink-0 font-sans text-sm font-bold tabular-nums text-gold-ink">
        [{n}]
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline underline-offset-2 break-words"
          dir="auto"
        >
          {source.title || source.url}
        </a>
        {details.length > 0 && (
          <p className="flex flex-wrap gap-x-2 text-xs leading-6 text-muted-foreground">
            {details.map((d, i) => (
              <Fragment key={i}>
                {i > 0 && <span aria-hidden="true">·</span>}
                <bdi>{d}</bdi>
              </Fragment>
            ))}
          </p>
        )}
        {source.claimPart && (
          <p className="text-xs leading-6" dir="auto">
            <span className="text-muted-foreground">{c("استُخدم في: ", "Used for: ")}</span>
            {source.claimPart}
          </p>
        )}
        <p className="print-url hidden break-all text-[11px] text-muted-foreground" dir="ltr">
          {source.url}
        </p>
        {source.archivedUrl && (
          <a
            href={source.archivedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary underline"
          >
            {c("نسخة مؤرشفة", "Archived copy")}
          </a>
        )}
      </div>
    </li>
  );
}
