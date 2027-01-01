import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Download,
  PauseCircle,
  ExternalLink,
  FileText,
  Loader2,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Textarea } from "@/components/ui/textarea";
import { VerdictBadge } from "@/components/verdict-badge";
import { cn } from "@/lib/utils";
import { useI18n, type TKey } from "@/lib/i18n";
import {
  PHASE_STEP_NAMES,
  SETTLED_NAMES,
  STEP_NAMES,
  liveStepText,
  quoteLink,
} from "@/lib/factcheck/names";
import { getSource } from "@/lib/factcheck/source";
import type { FactCheckRun, Phase, Source, StepSummary } from "@/lib/factcheck/types";
import { ImageLocationCard } from "./image-location";
import { ReviewChip } from "./review-chip";
import { RichText } from "./rich-text";

function useCopy() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === "ar" ? ar : en);
}

function ReviewerNote({ step }: { step: StepSummary | undefined }) {
  const c = useCopy();
  if (!step?.reviewIssues) return null;
  return (
    <p className="mt-2 rounded-lg border border-dashed p-2.5 text-xs leading-6" dir="auto">
      <span className="font-semibold">{c("المراجع: ", "Reviewer: ")}</span>
      {step.reviewIssues}
    </p>
  );
}

/** The plan DEFAME made (moment 1, where the human can give feedback in supervised mode). */
export function PlanCard({ run }: { run: FactCheckRun }) {
  const c = useCopy();
  const [open, setOpen] = useState(false); // details only when pressed
  if (!run.plan?.summary) return null;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-2xl border bg-card">
      <CollapsibleTrigger className="flex w-full items-center gap-3 px-4 py-3 text-start">
        <span className="flex-1 text-sm font-semibold">{c("خطة التحقق", "The plan")}</span>
        {run.plan.reviewStatus && <ReviewChip status={run.plan.reviewStatus} />}
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t px-4 pb-4 pt-3">
        <RichText text={run.plan.summary} sources={run.sources} className="text-sm leading-7" />
        <ReviewerNote step={run.plan} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function elapsed(from: string | undefined) {
  if (!from) return "";
  const s = Math.max(0, Math.floor((Date.now() - new Date(from).getTime()) / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

const PHASE_ORDER: Phase[] = [
  "planning",
  "gathering_evidence",
  "analysing",
  "reviewing",
  "finalizing",
];

/** What DEFAME is doing, like an LLM's "thinking" line: one collapsed line (current phase and
 * elapsed time, with a chevron) that opens into the phase checklist only when pressed. It is
 * shown while the claim is queued, running or paused, and removed when it finishes
 * (DECISIONS.md #23, #28). */
export function StatusLine({ run }: { run: FactCheckRun }) {
  const { lang } = useI18n();
  const c = useCopy();
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const queued = run.status === "queued";
  // Without the Reviewer there is no reviewing phase (DECISIONS.md #30)
  const phases = run.reviewerEnabled ? PHASE_ORDER : PHASE_ORDER.filter((p) => p !== "reviewing");
  const current = queued ? -1 : phases.indexOf(run.phase ?? "planning");
  const waiting = run.status === "paused";
  // Research only (#49): the sources are summarised, not judged
  const phaseName = (phase: Phase) =>
    run.researchOnly && phase === "analysing"
      ? { ar: "تلخيص المصادر", en: "Summarise the sources" }
      : PHASE_STEP_NAMES[phase];
  const currentName = current >= 0 ? phaseName(phases[current]!) : undefined;
  // The live step DEFAME reports (DECISIONS.md #35), else the phase
  const headline = queued
    ? c("في قائمة الانتظار", "In the queue")
    : run.currentStep && !waiting
      ? liveStepText(run.currentStep, lang === "ar" ? "ar" : "en")
      : currentName
        ? lang === "ar"
          ? currentName.ar
          : currentName.en
        : c("جارٍ الفحص", "Checking");
  return (
    <Collapsible open={open} onOpenChange={setOpen} role="status" aria-live="polite">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-start text-sm text-muted-foreground hover:text-foreground">
        {waiting ? (
          <PauseCircle className="size-4 shrink-0 text-ink" />
        ) : (
          <Loader2 className="size-4 shrink-0 animate-spin text-ink motion-reduce:animate-none" />
        )}
        <span
          key={headline} // each new step fades in
          dir="auto"
          className={cn(
            "min-w-0 truncate animate-in fade-in-0 duration-300",
            !waiting && "thinking-shimmer",
          )}
        >
          {headline}
          {/* the dots only after a plain step: after a query they'd land on the wrong side */}
          {!waiting && !queued && !run.currentStep?.detail && "…"}
        </span>
        {waiting && (
          <span className="text-xs text-primary">
            {run.pause ? c("بانتظار قرارك", "waiting for you") : c("متوقف مؤقتًا", "paused by you")}
          </span>
        )}
        <span className="tabular-nums" dir="ltr">
          {elapsed(run.startedAt ?? run.createdAt)}
        </span>
        <ChevronRight
          className={cn(
            "size-4 shrink-0 transition-transform rtl:rotate-180",
            open && "rotate-90 rtl:rotate-90",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="ms-2 mt-1 space-y-2 border-s ps-4">
          {phases.map((phase, i) => {
            const name = phaseName(phase);
            const state = i < current ? "done" : i === current ? "current" : "todo";
            return (
              <li key={phase} className="flex items-center gap-2.5 text-sm">
                {state === "done" ? (
                  <CheckCircle2 className="size-4 shrink-0 text-muted-foreground" />
                ) : state === "current" ? (
                  waiting ? (
                    <PauseCircle className="size-4 shrink-0 text-ink" />
                  ) : (
                    <Loader2 className="size-4 shrink-0 animate-spin text-ink motion-reduce:animate-none" />
                  )
                ) : (
                  <CircleDashed className="size-4 shrink-0 text-muted-foreground/60" />
                )}
                <span
                  className={cn(
                    state === "current" ? "font-medium text-foreground" : "text-muted-foreground",
                    state === "todo" && "text-muted-foreground/70",
                  )}
                >
                  {lang === "ar" ? name.ar : name.en}
                </span>
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A source's site (e.g. "facebook.com") when it has no title: the full address is in the link. */
function siteOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** One source; `n` is its number, as the step texts cite it ([1], [2], …). */
export function SourceRow({ source, n }: { source: Source; n?: number }) {
  const c = useCopy();
  const stance =
    source.stance === "refutes"
      ? c("ينفي", "Refutes")
      : source.stance === "supports"
        ? c("يؤيد", "Supports")
        : source.stance
          ? c("سياق", "Context")
          : null;
  const cred = source.credibility;
  const finding =
    source.partFinding === "supported"
      ? c("يدعم", "Supports")
      : source.partFinding === "refuted"
        ? c("يدحض", "Refutes")
        : source.partFinding === "unverified"
          ? c("لم يحسم", "Doesn't settle")
          : null;
  return (
    <li className="rounded-lg border bg-background/60 p-2.5">
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-start gap-1.5 text-sm font-medium hover:text-primary hover:underline"
      >
        {n !== undefined && <span className="shrink-0 text-primary">[{n}]</span>}
        <span className="min-w-0 flex-1 break-words" dir="auto">
          {source.title || source.publisher || siteOf(source.url)}
        </span>
        <ExternalLink className="mt-0.5 size-3.5 shrink-0 opacity-60" />
      </a>
      {source.claimPart && (
        <p className="mt-1.5 text-xs leading-5" dir="auto">
          <span
            className={cn(
              "me-1.5 rounded px-1.5 py-0.5 font-medium",
              source.partFinding === "refuted"
                ? "bg-verdict-false/10 text-verdict-false"
                : source.partFinding === "supported"
                  ? "bg-verdict-true/10 text-verdict-true"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {finding ?? c("جزء الادعاء", "Claim part")}
          </span>
          {source.claimPart}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
        {source.publisher && (
          <span className="font-medium text-ink/80" dir="auto">
            {source.publisher}
          </span>
        )}
        {source.publishedOn && <span dir="ltr">{source.publishedOn}</span>}
        {cred !== undefined && (
          <span
            className={cn(
              "rounded px-1.5",
              cred < 0.4 ? "bg-verdict-false/10 text-verdict-false" : "bg-muted",
            )}
          >
            {c("الموثوقية", "Credibility")} {Math.round(cred * 100)}%
          </span>
        )}
        {stance && <span className="rounded bg-muted px-1.5">{stance}</span>}
        {source.snippetOnly && (
          <span className="rounded bg-muted px-1.5">{c("من المقتطف فقط", "Snippet only")}</span>
        )}
        {source.seenOnly && (
          <span className="rounded bg-muted px-1.5">
            {c("الصورة ظهرت هنا، لم تُقرأ الصفحة", "Image seen here, page not read")}
          </span>
        )}
        {source.addedBy === "reviewer" && (
          <span className="rounded bg-muted px-1.5">
            {c("أضافه المراجع", "Added by the Reviewer")}
          </span>
        )}
        {source.archivedUrl && (
          <a
            href={source.archivedUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded bg-muted px-1.5 hover:underline"
          >
            {c("نسخة مؤرشفة", "Archived copy")}
          </a>
        )}
      </div>
      {source.quote ? (
        // The exact words from the page, with a link that opens the page at them (#45)
        <blockquote className="mt-1.5 border-s-2 border-primary/40 ps-2 text-xs leading-5">
          <p dir="auto" className="text-start">
            «{source.quote}»
          </p>
          <a
            href={quoteLink(source.url, source.quote)}
            target="_blank"
            rel="noreferrer"
            className="mt-0.5 inline-flex items-center gap-1 text-primary hover:underline"
          >
            {c("افتح الصفحة عند هذا المقطع", "Open the page at this passage")}
            <ExternalLink className="size-3" />
          </a>
        </blockquote>
      ) : (
        source.passage && (
          <details className="mt-1.5 text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-ink">
              {c("المقطع ذو الصلة", "Relevant passage")}
            </summary>
            <p
              className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded bg-muted/60 p-2 leading-5"
              dir="auto"
            >
              {source.passage}
            </p>
          </details>
        )
      )}
    </li>
  );
}

function Endorse({ run }: { run: FactCheckRun }) {
  const c = useCopy();
  const [endorsed, setEndorsed] = useState<boolean | null>(run.endorsement?.endorsed ?? null);
  const [rating, setRating] = useState(run.endorsement?.rating ?? 0);
  const [comment, setComment] = useState(run.endorsement?.comment ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  async function save() {
    if (endorsed === null) return;
    setState("saving");
    try {
      await getSource().endorse(run.id, {
        endorsed,
        ...(rating ? { rating } : {}),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      setState("saved");
    } catch (e) {
      setState(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <div className="mt-4 rounded-xl border bg-background/60 p-3">
      <p className="text-sm font-medium">
        {c("هل تنشر هذا التفسير؟", "Would you publish this explanation?")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {([true, false] as const).map((v) => (
          <Button
            key={String(v)}
            size="sm"
            variant={endorsed === v ? "default" : "outline"}
            onClick={() => setEndorsed(v)}
          >
            {v ? c("نعم", "Yes") : c("لا", "No")}
          </Button>
        ))}
        <span className="ms-2 flex" aria-label={c("التقييم", "Rating")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n === rating ? 0 : n)}
              aria-label={`${n}/5`}
            >
              <Star
                className={cn(
                  "size-4",
                  n <= rating ? "fill-primary text-primary" : "text-muted-foreground",
                )}
              />
            </button>
          ))}
        </span>
      </div>
      <Textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        dir="auto"
        placeholder={c("تعليق (اختياري)", "Comment (optional)")}
        className="mt-2 min-h-14 bg-card"
      />
      <div className="mt-2 flex items-center gap-3">
        <Button
          size="sm"
          disabled={endorsed === null || state === "saving"}
          onClick={() => void save()}
        >
          {c("حفظ", "Save")}
        </Button>
        {state === "saved" && (
          <span className="text-xs text-verdict-true">{c("حُفظ", "Saved")}</span>
        )}
        {state !== "idle" && state !== "saving" && state !== "saved" && (
          <span className="text-xs text-destructive">{state}</span>
        )}
      </div>
    </div>
  );
}

/** The verdict with its analysis (moment 2): labels, analysis, sources, the Reviewer's issues,
 * the human's decisions, downloads and the endorsement. */
export function VerdictCard({
  run,
  onOpenReview,
}: {
  run: FactCheckRun;
  onOpenReview: () => void;
}) {
  const { lang, t } = useI18n();
  const c = useCopy();
  const decision = [...run.decisions]
    .reverse()
    .find((d) => d.action === "label" || d.action === "comment");
  async function download(path: string) {
    window.open(await getSource().reportUrl(path), "_blank", "noopener");
  }
  return (
    <section className="rounded-2xl border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold">{c("الحكم النهائي", "Final verdict")}</span>
        <VerdictBadge verdict={run.finalVerdict ?? null} className="px-3 py-1 text-sm" />
        {run.settledBy && (
          <span className="text-xs text-muted-foreground">
            {c(SETTLED_NAMES[run.settledBy].ar, SETTLED_NAMES[run.settledBy].en)}
          </span>
        )}
        <Button className="ms-auto" variant="outline" onClick={onOpenReview}>
          <FileText />
          {c("المراجعة", "Review")}
        </Button>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">{c("الوكيل:", "Agent:")}</dt>
          <dd>
            <VerdictBadge verdict={run.agentVerdict ?? null} />
          </dd>
        </div>
        {run.reviewerVerdict && (
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{c("المراجع:", "Reviewer:")}</dt>
            <dd>
              <VerdictBadge verdict={run.reviewerVerdict} />
            </dd>
          </div>
        )}
      </dl>
      {run.highImpact && (
        <p
          role="note"
          className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm leading-6"
          dir="auto"
        >
          <strong>{c("ادعاء صحي عالي الأثر", "High-impact health claim")}</strong>
          {run.highImpactReason && (
            <>
              : <bdi>{run.highImpactReason}</bdi>
            </>
          )}
          .{" "}
          {c(
            "أُحيل إلى مراجعة بشرية؛ يحتاج الحكم إلى تأكيد مدقق.",
            "Escalated for human review; a fact-checker must confirm the verdict.",
          )}
        </p>
      )}
      {run.needsHumanReview && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-verdict-missing-context/40 bg-verdict-missing-context/10 p-3 text-sm leading-6">
          {c(
            "يحتاج إلى مراجعة بشرية: لم يصل النظام إلى نتيجة، والقرار للمدقق.",
            "Needs human review: the system reached no conclusion; a fact-checker decides.",
          )}
        </p>
      )}
      {decision && (
        <p
          className="mt-3 flex items-start gap-2 rounded-lg bg-primary-soft p-3 text-sm leading-6"
          dir="auto"
        >
          <span>
            <strong>
              {decision.action === "label"
                ? c("قرار المدقق: ", "Fact-checker's decision: ")
                : c("تعليق المدقق: ", "Fact-checker's comment: ")}
            </strong>
            {decision.label && t(`v.${decision.label}` as TKey)}
            {(decision.reason || decision.feedback) && (
              <> — {decision.reason ?? decision.feedback}</>
            )}
          </span>
        </p>
      )}

      {run.verdictStep?.summary && (
        <div className="mt-4">
          <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            {lang === "ar" ? STEP_NAMES.verdict.ar : STEP_NAMES.verdict.en}
            {run.verdictStep.reviewStatus && <ReviewChip status={run.verdictStep.reviewStatus} />}
          </h4>
          <RichText
            text={run.verdictStep.summary}
            sources={run.sources}
            className="text-sm leading-7"
          />
          <ReviewerNote step={run.verdictStep} />
        </div>
      )}
      {run.analysis?.summary && (
        <Collapsible className="mt-4">
          <CollapsibleTrigger className="flex items-center gap-2 text-sm font-semibold hover:text-primary">
            {lang === "ar" ? STEP_NAMES.analysis.ar : STEP_NAMES.analysis.en}
            {run.analysis.reviewStatus && <ReviewChip status={run.analysis.reviewStatus} />}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <RichText
              text={run.analysis.summary}
              sources={run.sources}
              className="mt-2 max-h-96 overflow-y-auto text-sm leading-7"
            />
            <ReviewerNote step={run.analysis} />
          </CollapsibleContent>
        </Collapsible>
      )}
      {run.geolocation && <ImageLocationCard result={run.geolocation} />}
      {run.sources.length > 0 && (
        <Collapsible className="mt-4">
          <CollapsibleTrigger className="text-sm font-semibold hover:text-primary">
            {c("المصادر", "Sources")} ({run.sources.length})
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 space-y-1.5">
              {run.sources.map((s, i) => (
                <SourceRow key={`${s.url}-${s.addedBy}`} source={s} n={i + 1} />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}

      {(run.report?.markdownPath || run.report?.pdfPath) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {run.report.pdfPath && (
            <Button size="sm" variant="outline" onClick={() => void download(run.report!.pdfPath!)}>
              <Download />
              PDF
            </Button>
          )}
          {run.report.recordPdfPath && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void download(run.report!.recordPdfPath!)}
            >
              <Download />
              {c("التقرير التفصيلي (PDF)", "Detailed report (PDF)")}
            </Button>
          )}
          {run.report.markdownPath && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void download(run.report!.markdownPath!)}
            >
              <Download />
              .md
            </Button>
          )}
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground" dir="ltr">
        {run.durationSeconds !== undefined && `${Math.round(run.durationSeconds / 60)} min`}
        {run.costUsd !== undefined && ` · $${run.costUsd.toFixed(3)}`}
      </p>
      <Endorse run={run} />
    </section>
  );
}
