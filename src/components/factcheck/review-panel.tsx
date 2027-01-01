import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerdictBadge } from "@/components/verdict-badge";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import {
  CLAIM_TYPE_NAMES,
  OUTPUT_NAMES,
  SETTLED_NAMES,
  STEP_NAMES,
  modeName,
} from "@/lib/factcheck/names";
import { getSource } from "@/lib/factcheck/source";
import type { FactCheckRun, ReviewStatus } from "@/lib/factcheck/types";
import { ImageLocation } from "./image-location";
import { ReviewChip } from "./review-chip";
import { SourceRow } from "./run-cards";
import { RichText } from "./rich-text";

type StepName = "plan" | "analysis" | "verdict";
interface Block {
  id: StepName | "summary" | "claim" | "parts" | "evidence" | "place";
  heading: string;
  text: string;
  /** Lists (claim parts, evidence) instead of text: they take no Reviewer comments */
  content?: ReactNode;
}
/** A Reviewer comment beside the step it is about (Google Docs style). */
interface Comment {
  id: string;
  blockId: Block["id"];
  body: string;
  stage: StepName;
  status: ReviewStatus;
}

/** A step's text; with a Reviewer comment, the text is marked and the comment card sits beside it. */
/** The justification's first point (or first sentence), for the executive summary. */
function firstPoint(text?: string) {
  const line = text
    ?.split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (!line) return undefined;
  if (/^[-*•]\s+/.test(line)) return line.replace(/^[-*•]\s+/, "");
  return line.split(/(?<=[.!?؟])\s/)[0];
}

/** The report's title and details, as in the downloaded report. */
function ReportTitle({ run }: { run: FactCheckRun }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const rows: [string, ReactNode][] = [
    [
      c("رقم التقرير", "Report ID"),
      <bdi key="id" dir="ltr">
        {run.id.slice(0, 8)}
      </bdi>,
    ],
    [
      c("التاريخ", "Date"),
      new Date(run.finishedAt ?? run.createdAt).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    ],
    [
      c("نوع الادعاء", "Claim type"),
      c(CLAIM_TYPE_NAMES[run.claimType].ar, CLAIM_TYPE_NAMES[run.claimType].en),
    ],
    [
      c("نمط المراجعة", "Review mode"),
      (run.researchOnly ? `${c(OUTPUT_NAMES.research.ar, OUTPUT_NAMES.research.en)} · ` : "") +
        modeName(run.mode, lang),
    ],
    [
      c("الحكم النهائي", "Final verdict"),
      <VerdictBadge key="v" verdict={run.finalVerdict ?? null} />,
    ],
  ];
  if (run.settledBy) {
    const s = SETTLED_NAMES[run.settledBy];
    rows.push([c("حُسم الحكم", "Settled"), c(s.ar, s.en)]);
  }
  return (
    <header className="mb-6 border-b-2 border-ink/20 pb-4">
      <h2 className="text-xl font-bold">{c("تقرير التحقق", "Fact-Check Report")}</h2>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm @md:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center gap-2">
            <dt className="shrink-0 text-muted-foreground">{label}:</dt>
            <dd className="min-w-0">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs italic text-muted-foreground">
        {c(
          "أعدّه نظام ذكاء اصطناعي كمسودة؛ الحكم النهائي لمدققي فتبينوا.",
          "Prepared by an AI system as a draft. The final verdict rests with Fatabyyano's fact-checkers.",
        )}
      </p>
    </header>
  );
}

function CommentedText({
  comment,
  active,
  setActive,
  markRefs,
  children,
}: {
  comment?: Comment | undefined;
  active: string | null;
  setActive: (id: string) => void;
  markRefs: Map<string, HTMLElement>;
  children: ReactNode;
}) {
  if (!comment) return <>{children}</>;
  return (
    <div
      ref={(el) => void (el ? markRefs.set(comment.id, el) : markRefs.delete(comment.id))}
      onClick={() => setActive(comment.id)}
      className={cn(
        "cursor-pointer rounded-md border-s-2 ps-3 transition-colors",
        active === comment.id ? "border-primary bg-primary/10" : "border-primary/50",
      )}
    >
      {children}
    </div>
  );
}

function CommentCard({
  comment,
  active,
  onClick,
}: {
  comment: Comment;
  active: boolean;
  onClick: () => void;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border bg-card p-3 text-start text-sm shadow-sm transition",
        active ? "border-primary shadow-md ring-1 ring-primary/30" : "hover:border-primary/40",
      )}
    >
      <div className="mb-1.5 flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-ink-foreground">
          {c("م", "R")}
        </span>
        <span className="text-xs font-semibold">{c("المراجع", "Reviewer")}</span>
        <span className="text-[11px] text-muted-foreground">
          · {lang === "ar" ? STEP_NAMES[comment.stage].ar : STEP_NAMES[comment.stage].en}
        </span>
        <ReviewChip status={comment.status} className="ms-auto" />
      </div>
      <p className="whitespace-pre-wrap leading-6" dir="auto">
        {comment.body}
      </p>
    </button>
  );
}

export function ReviewPanel({ run, onClose }: { run: FactCheckRun; onClose: () => void }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [active, setActive] = useState<string | null>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  const doc = useRef<HTMLDivElement>(null);
  const markRefs = useRef(new Map<string, HTMLElement>()).current;
  const cardRefs = useRef(new Map<string, HTMLElement>()).current;

  const { blocks, comments } = useMemo(() => {
    const name = (s: StepName) => (lang === "ar" ? STEP_NAMES[s].ar : STEP_NAMES[s].en);
    // A formal report (DECISIONS.md #40, #44), as the downloaded one: an executive summary, the
    // claim and its result, then how it was checked (claim parts, plan, evidence collected,
    // analysis). Sections are numbered; empty ones are hidden.
    const keyFinding = firstPoint(run.verdictStep?.summary);
    const blocks: Block[] = [];
    if (run.finalVerdict || keyFinding) {
      blocks.push({
        id: "summary",
        heading: c("الملخص التنفيذي", "Executive summary"),
        text: "",
        content: (
          <ul className="list-disc space-y-2 ps-5 text-[15px] leading-8">
            <li>
              <span className="font-semibold">{c("الحكم:", "Verdict:")}</span>{" "}
              <VerdictBadge verdict={run.finalVerdict ?? null} />
            </li>
            <li>
              <span className="font-semibold">{c("الحالة:", "Status:")}</span>{" "}
              {run.needsHumanReview
                ? c("تحتاج إلى مراجعة بشرية", "Needs human review")
                : c("مسودة تتطلب مراجعة تحريرية", "Draft for editorial review")}
            </li>
            {keyFinding && (
              <li>
                <span className="font-semibold">{c("أبرز النتائج:", "Key finding:")}</span>
                <RichText text={keyFinding} sources={run.sources} className="inline" />
              </li>
            )}
          </ul>
        ),
      });
    }
    blocks.push({
      id: "claim",
      heading: c("الادعاء", "Claim"),
      text: run.claim.text || c("صورة", "Image"),
    });
    const comments: Comment[] = [];
    const addStep = (id: StepName, step: FactCheckRun["plan"]) => {
      if (!step?.summary) return;
      const heading =
        id === "verdict"
          ? c("الحكم والتبرير", "Verdict and justification")
          : id === "analysis" && run.researchOnly
            ? c("ملخص البحث", "Research summary")
            : name(id);
      blocks.push({ id, heading, text: step.summary });
      if (step.reviewIssues) {
        comments.push({
          id: `c-${id}`,
          blockId: id,
          body: step.reviewIssues,
          stage: id,
          status: step.reviewStatus ?? "not_reviewed",
        });
      }
    };
    addStep("verdict", run.verdictStep);
    if (run.researchOnly) addStep("analysis", run.analysis); // the result itself, so it comes first
    if (run.claimParts.length > 0) {
      blocks.push({
        id: "parts",
        heading: c("أجزاء الادعاء", "Claim parts"),
        text: "",
        content: (
          <ul className="space-y-1.5 text-sm leading-6">
            {run.claimParts.map((p, i) => (
              <li key={i} className="flex items-start gap-2" dir="auto">
                <span
                  className={cn(
                    "mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-medium",
                    p.finding === "refuted"
                      ? "bg-verdict-false/10 text-verdict-false"
                      : p.finding === "supported"
                        ? "bg-verdict-true/10 text-verdict-true"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {p.finding === "refuted"
                    ? c("مدحوض", "Refuted")
                    : p.finding === "supported"
                      ? c("مدعوم", "Supported")
                      : c("لم يُحسم", "Unverified")}
                </span>
                <span>
                  {p.part}
                  {p.core && (
                    <span className="ms-1.5 text-xs text-muted-foreground">
                      ({c("الادعاء الأساسي", "core claim")})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ),
      });
    }
    addStep("plan", run.plan);
    if (run.sources.length > 0) {
      blocks.push({
        id: "evidence",
        heading: `${c("الأدلة التي جُمعت", "Evidence collected")} (${run.sources.length})`,
        text: "",
        content: (
          <ul className="space-y-1.5">
            {run.sources.map((s, i) => (
              <SourceRow key={`${s.url}-${s.addedBy}`} source={s} n={i + 1} />
            ))}
          </ul>
        ),
      });
    }
    if (run.geolocation) {
      blocks.push({
        id: "place",
        heading: c("موقع الصورة (تقدير)", "Where the image was taken (estimate)"),
        text: "",
        content: <ImageLocation result={run.geolocation} />,
      });
    }
    if (!run.researchOnly) addStep("analysis", run.analysis);
    return { blocks, comments };
  }, [run, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Place each comment next to its step's text, pushing cards down so they don't overlap
  useLayoutEffect(() => {
    const place = () => {
      const base = doc.current?.getBoundingClientRect().top ?? 0;
      const order = comments
        .map((cm) => ({
          id: cm.id,
          top: (markRefs.get(cm.id)?.getBoundingClientRect().top ?? base) - base,
        }))
        .sort((a, b) => a.top - b.top);
      const next: Record<string, number> = {};
      let bottom = 0;
      for (const { id, top } of order) {
        const y = Math.max(top - 8, bottom);
        next[id] = y;
        bottom = y + (cardRefs.get(id)?.offsetHeight ?? 120) + 10;
      }
      setTops((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    place();
    const ro = new ResizeObserver(place);
    if (doc.current) ro.observe(doc.current);
    return () => ro.disconnect();
  }, [comments, markRefs, cardRefs]);

  async function download(path: string) {
    window.open(await getSource().reportUrl(path), "_blank", "noopener");
  }

  const marginHeight = Math.max(
    0,
    ...comments.map((cm) => (tops[cm.id] ?? 0) + (cardRefs.get(cm.id)?.offsetHeight ?? 120)),
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted/40">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4">
        <h2 className="text-sm font-semibold">{c("المراجعة", "Review")}</h2>
        <span className="rounded-full bg-primary-soft px-2 text-xs font-semibold text-primary">
          {comments.length}
        </span>
        <div className="ms-auto flex items-center gap-1">
          {run.report?.markdownPath && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void download(run.report!.markdownPath!)}
            >
              <Download />
              .md
            </Button>
          )}
          {run.report?.pdfPath && (
            <Button variant="ghost" size="sm" onClick={() => void download(run.report!.pdfPath!)}>
              <Download />
              PDF
            </Button>
          )}
          {run.report?.recordPdfPath && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void download(run.report!.recordPdfPath!)}
            >
              <Download />
              {c("التفصيلي", "Detailed")}
            </Button>
          )}
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={c("إغلاق", "Close")}>
            <X />
          </Button>
        </div>
      </header>
      <div className="@container min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div className="flex gap-4">
          <article
            ref={doc}
            className="min-w-0 flex-1 rounded-xl bg-card px-6 py-7 shadow-sm ring-1 ring-border md:px-9"
          >
            <ReportTitle run={run} />
            {blocks.map((block, i) => (
              <section key={block.id} className="mb-6">
                <h3 className="mb-2 border-b pb-1 text-base font-bold">
                  {i + 1}. {block.heading}
                </h3>
                {block.content ??
                  (block.id === "claim" ? (
                    // the claim exactly as submitted
                    <p className="whitespace-pre-wrap text-[15px] leading-8" dir="auto">
                      {block.text}
                    </p>
                  ) : (
                    <CommentedText
                      comment={comments.find((cm) => cm.blockId === block.id)}
                      active={active}
                      setActive={setActive}
                      markRefs={markRefs}
                    >
                      <RichText
                        text={block.text}
                        sources={run.sources}
                        className="text-[15px] leading-8"
                      />
                    </CommentedText>
                  ))}
                <div className="mt-2 space-y-2 @xl:hidden">
                  {comments
                    .filter((cm) => cm.blockId === block.id)
                    .map((cm) => (
                      <CommentCard
                        key={cm.id}
                        comment={cm}
                        active={active === cm.id}
                        onClick={() => setActive(cm.id)}
                      />
                    ))}
                </div>
              </section>
            ))}
          </article>
          <aside
            aria-label={c("ملاحظات المراجع", "Reviewer comments")}
            className="relative hidden w-56 shrink-0 @xl:block"
            style={{ minHeight: marginHeight }}
          >
            {comments.map((cm) => (
              <div
                key={cm.id}
                ref={(el) => void (el ? cardRefs.set(cm.id, el) : cardRefs.delete(cm.id))}
                className="absolute inset-x-0 transition-[top] duration-200"
                style={{ top: tops[cm.id] ?? 0 }}
              >
                <CommentCard
                  comment={cm}
                  active={active === cm.id}
                  onClick={() => setActive(cm.id)}
                />
              </div>
            ))}
          </aside>
        </div>
        {comments.length === 0 && (
          <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            {run.reviewerEnabled
              ? c("لا ملاحظات من المراجع.", "No Reviewer comments.")
              : c("كان المراجع متوقفًا في هذا الفحص.", "The Reviewer was off for this check.")}
          </p>
        )}
      </div>
    </div>
  );
}
