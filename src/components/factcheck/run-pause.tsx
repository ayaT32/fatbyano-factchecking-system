import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import type { FactCheckRun } from "@/lib/factcheck/types";

/** The user's own pause: stop a running check after its current step, and continue it (#50). */
export function RunPause({
  run,
  onPause,
  onResume,
}: {
  run: FactCheckRun;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  // The step at which the button was pressed: it stays off until the run moves on from there
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const active = run.status === "running" || run.status === "queued";
  const paused = run.status === "paused" && !run.pause;
  if (!active && !paused) return null; // a pause that asks for a decision has its own card

  const pausing = active && (run.currentStep?.kind === "pausing" || sentAt === "pause");
  const resuming = paused && sentAt === "resume";
  async function send(what: "pause" | "resume") {
    setSentAt(what);
    setError(null);
    try {
      await (what === "pause" ? onPause() : onResume());
    } catch (e) {
      setSentAt(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="space-y-2">
      {paused ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
          <p className="min-w-0 flex-1 text-sm">
            {c(
              "أوقفت الفحص مؤقتًا. ما جُمع حتى الآن محفوظ.",
              "You paused this check. Everything gathered so far is kept.",
            )}
          </p>
          <Button size="sm" disabled={resuming} onClick={() => void send("resume")}>
            <Play className="rtl:-scale-x-100" />
            {resuming ? c("يُستأنف…", "Resuming…") : c("متابعة الفحص", "Resume")}
          </Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" disabled={pausing} onClick={() => void send("pause")}>
          <Pause />
          {pausing
            ? c("يتوقف بعد الخطوة الحالية…", "Pausing after the current step…")
            : c("إيقاف مؤقت", "Pause")}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive" dir="auto">
          {error}
        </p>
      )}
    </div>
  );
}
