import { useState } from "react";
import { Download, FileText, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { VerdictBadge } from "@/components/verdict-badge";
import { useI18n } from "@/lib/i18n";
import { getSource } from "@/lib/factcheck/source";
import type { FactCheckRun, Label } from "@/lib/factcheck/types";
import { LabelPicker } from "./label-picker";
import { RichText } from "./rich-text";
import { SourceRow } from "./run-cards";

/** The fact-checker's own verdict on a research-only check: optional, and it can be changed. */
function OwnVerdict({
  run,
  onVerdict,
}: {
  run: FactCheckRun;
  onVerdict: (label: Label, reason: string) => Promise<void>;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const decision = [...run.decisions].reverse().find((d) => d.point === "research");
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState<Label | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function edit() {
    setLabel(decision?.label ?? null);
    setReason(decision?.reason ?? "");
    setError("");
    setOpen(true);
  }
  async function save() {
    if (!label) return;
    setBusy(true);
    setError("");
    try {
      await onVerdict(label, reason.trim());
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 rounded-xl border bg-background/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">{c("حكمك", "Your verdict")}</h4>
        {decision?.label && <VerdictBadge verdict={decision.label} />}
        {!open && (
          <Button size="sm" variant="outline" className="ms-auto" onClick={edit}>
            <Scale />
            {decision ? c("غيّر حكمك", "Change it") : c("أضف حكمك", "Add your verdict")}
          </Button>
        )}
      </div>
      {!open && decision?.reason && (
        <p className="mt-2 text-start text-sm leading-6" dir="auto">
          {decision.reason}
        </p>
      )}
      {!open && !decision && (
        <p className="mt-1 text-xs text-muted-foreground">
          {c(
            "اختياري: اقرأ المصادر ثم سجّل حكمك متى شئت.",
            "Optional: read the sources, then record your verdict whenever you like.",
          )}
        </p>
      )}
      {open && (
        <div className="mt-3 space-y-3">
          <LabelPicker value={label} onChange={setLabel} />
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
            maxLength={2000}
            dir="auto"
            aria-label={c("السبب", "Reason")}
            placeholder={c("السبب (مطلوب)", "Reason (required)")}
            className="min-h-20 bg-background"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive" dir="auto">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy || !label || reason.trim().length < 3}
              onClick={() => void save()}
            >
              {c("احفظ الحكم", "Save the verdict")}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              {c("إلغاء", "Cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A finished research-only check (DECISIONS.md #49): what the sources say, the sources, and room
 * for the fact-checker's own verdict. The AI gives none. */
export function ResearchCard({
  run,
  onOpenReview,
  onVerdict,
}: {
  run: FactCheckRun;
  onOpenReview: () => void;
  onVerdict: (label: Label, reason: string) => Promise<void>;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  async function download(path: string) {
    window.open(await getSource().reportUrl(path), "_blank", "noopener");
  }
  const files = [
    ["PDF", run.report?.pdfPath],
    [".md", run.report?.markdownPath],
  ] as const;
  return (
    <section className="rounded-2xl border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">{c("البحث جاهز", "Research ready")}</h3>
        <span className="text-xs text-muted-foreground">
          {c("لم يُصدر الذكاء الاصطناعي حكماً", "The AI gave no verdict")}
        </span>
        <Button className="ms-auto" variant="outline" onClick={onOpenReview}>
          <FileText />
          {c("التقرير", "Report")}
        </Button>
      </div>
      {run.analysis?.summary && (
        <RichText
          text={run.analysis.summary}
          sources={run.sources}
          className="mt-3 text-sm leading-7"
        />
      )}
      <h4 className="mt-5 text-sm font-semibold">
        {c("المصادر", "Sources")} ({run.sources.length})
      </h4>
      {run.sources.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {c("لم يُعثر على مصدر مفيد.", "No useful source was found.")}
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {run.sources.map((s, i) => (
            <SourceRow key={`${s.url}-${s.addedBy}`} source={s} n={i + 1} />
          ))}
        </ul>
      )}
      <OwnVerdict run={run} onVerdict={onVerdict} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {files.map(
          ([name, path]) =>
            path && (
              <Button key={name} size="sm" variant="outline" onClick={() => void download(path)}>
                <Download />
                {name}
              </Button>
            ),
        )}
        <span className="ms-auto text-[11px] text-muted-foreground" dir="ltr">
          {run.durationSeconds !== undefined && `${Math.round(run.durationSeconds / 60)} min`}
          {run.costUsd !== undefined && ` · $${run.costUsd.toFixed(3)}`}
        </span>
      </div>
    </section>
  );
}
