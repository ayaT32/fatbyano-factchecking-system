import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { FileText, Menu, PanelLeftClose, PanelLeftOpen, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useStoredFlag } from "@/hooks/use-stored-flag";
import { cn } from "@/lib/utils";
import { useI18n, type TKey } from "@/lib/i18n";
import { getSource, useRun, useSessions } from "@/lib/factcheck/source";
import { CLAIM_TYPE_NAMES, OUTPUT_NAMES, modeName } from "@/lib/factcheck/names";
import { checkLink } from "@/lib/factcheck/links";
import type { ClaimType, SessionSummary, StartInput } from "@/lib/factcheck/types";
import { Composer } from "./composer";
import { DeleteClaim } from "./delete-claim";
import { PauseCard } from "./pause-card";
import { ResearchCard } from "./research-card";
import { ReviewPanel } from "./review-panel";
import { PlanCard, StatusLine, VerdictCard } from "./run-cards";
import { RunPause } from "./run-pause";
import { StopButton } from "./stop-button";
import { ImageChecks } from "@/components/image-checks";

function SessionsSidebar({
  activeId,
  claimType,
  onNavigate,
  onFold,
}: {
  activeId: string | undefined;
  claimType: ClaimType | undefined;
  onFold?: () => void;
  onNavigate?: () => void;
}) {
  const { lang, t } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sessions = useSessions(claimType);
  const link = checkLink(claimType ?? "general");
  const navigate = useNavigate();

  const statusLine = (s: SessionSummary) =>
    s.status === "paused"
      ? s.userPaused
        ? c("متوقف مؤقتًا", "Paused")
        : c("بانتظار قرارك", "Waiting for you")
      : s.status === "running" || s.status === "queued"
        ? c("قيد الفحص…", "Checking…")
        : s.status === "failed"
          ? c("فشل", "Failed")
          : s.status === "cancelled"
            ? c("أُوقف", "Stopped")
            : s.status === "done" && !s.finalVerdict
              ? c("البحث جاهز", "Research ready")
              : null;

  return (
    <div className="flex h-full flex-col bg-muted/40 p-3">
      <a
        href={link()}
        onClick={(e) => {
          e.preventDefault();
          void navigate({ href: link() });
          onNavigate?.();
        }}
        className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
      >
        <PenLine className="size-4" />
        {c("فحص جديد", "New fact-check")}
      </a>
      <div className="mb-1 mt-4 flex min-h-8 items-center justify-between ps-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {claimType === "health"
            ? c("سجل الادعاءات الصحية", "Health claims history")
            : claimType === "general"
              ? c("سجل الادعاءات العامة", "General claims history")
              : null}
        </p>
        {onFold && (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onFold}
            aria-label={c("طي السجل", "Fold history")}
            title={c("طي السجل", "Fold history")}
          >
            <PanelLeftClose className="rtl:-scale-x-100" />
          </Button>
        )}
      </div>
      <nav
        aria-label={c("الجلسات", "Sessions")}
        className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1"
      >
        {sessions?.length === 0 && (
          <p className="px-3 text-xs text-muted-foreground">
            {c("لا جلسات بعد.", "No sessions yet.")}
          </p>
        )}
        {sessions?.map((s) => (
          <div
            key={s.id}
            className={cn(
              "group flex items-start rounded-lg pe-1 text-sm",
              s.id === activeId
                ? "bg-accent font-medium text-accent-foreground"
                : "hover:bg-accent/60",
            )}
          >
            <a
              href={link(s.id)}
              onClick={(e) => {
                e.preventDefault();
                void navigate({ href: link(s.id) });
                onNavigate?.();
              }}
              aria-current={s.id === activeId ? "page" : undefined}
              className="flex min-w-0 flex-1 items-start gap-2 rounded-lg py-2 pe-1 ps-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate" dir="auto">
                  {s.title}
                </span>
                {statusLine(s) ? (
                  <span
                    className={cn(
                      "mt-0.5 flex items-center gap-1 text-[11px]",
                      s.status === "paused"
                        ? "font-semibold text-primary"
                        : "text-muted-foreground",
                    )}
                  >
                    {statusLine(s)}
                  </span>
                ) : s.finalVerdict ? (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {t(`v.${s.finalVerdict}` as TKey)}
                  </span>
                ) : null}
              </span>
              {s.status === "paused" && (
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
              )}
            </a>
            <DeleteClaim
              id={s.id}
              title={s.title}
              // Always there, but quiet until it is used
              className="mt-1 size-7 shrink-0 opacity-60 hover:opacity-100 focus-visible:opacity-100"
              {...(s.id === activeId ? { onDeleted: () => void navigate({ href: link() }) } : {})}
            />
          </div>
        ))}
      </nav>
    </div>
  );
}

export function FactCheckWorkspace({
  id,
  claimType,
  initialText,
}: {
  id?: string;
  /** From the URL; an opened session's own type wins, as older links don't say it */
  claimType?: ClaimType;
  initialText?: string;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const navigate = useNavigate();
  const run = useRun(id);
  const type = run?.claimType ?? claimType ?? (run === null ? "general" : undefined);
  const link = checkLink(type ?? "general");
  // Keep the URL's type right, so the menu highlights the page the session belongs to
  const urlType = run && run.claimType !== claimType ? run.claimType : undefined;
  useEffect(() => {
    if (id && urlType) void navigate({ href: checkLink(urlType)(id), replace: true });
  }, [id, urlType, navigate]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [historyFolded, foldHistory] = useStoredFlag("fc-history-folded");
  const bottom = useRef<HTMLDivElement>(null);
  const source = getSource();

  useEffect(() => {
    setReviewOpen(false);
  }, [id]);
  // Follow the run as new steps and pauses arrive. (Braces matter: newer browsers make
  // scrollIntoView return a Promise, which React would take for a cleanup function.)
  const progress = run ? `${run.status}:${run.phase}:${run.pause?.id}:${run.plan ? 1 : 0}` : "";
  const atSearchPause = run?.pause?.point === "search"; // a long card, which scrolls to its own top
  useEffect(() => {
    if (atSearchPause) return;
    void bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [progress, atSearchPause]);

  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  async function restart(claimId: string) {
    setRestarting(true);
    setRestartError(null);
    try {
      const newId = await source.restart(claimId);
      await navigate({ href: link(newId) });
    } catch (e) {
      setRestartError(e instanceof Error ? e.message : String(e));
    } finally {
      setRestarting(false);
    }
  }

  async function start(input: StartInput) {
    const newId = await source.start(input);
    await navigate({ href: link(newId) });
  }

  const side = lang === "ar" ? "right" : "left";
  const reviewSide = lang === "ar" ? "left" : "right";

  return (
    <TooltipProvider>
      {/* Sits inside the app shell (its sidebar, header and nav stay as they are) and
          fills the content area, so only the conversation scrolls. */}
      <div className="flex h-[calc(100dvh-9rem)] min-h-[32rem] overflow-hidden rounded-2xl border border-border bg-card shadow-sheet md:h-[calc(100dvh-1.875rem)]">
        {!historyFolded && (
          <aside className="hidden w-60 shrink-0 border-e border-border lg:block">
            <SessionsSidebar activeId={id} claimType={type} onFold={() => foldHistory(true)} />
          </aside>
        )}
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side={side} className="w-72 p-0 [&>button]:hidden">
            <SheetTitle className="sr-only">{c("الجلسات", "Sessions")}</SheetTitle>
            <SessionsSidebar activeId={id} claimType={type} onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        <main className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 md:px-5">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMenuOpen(true)}
              aria-label={c("الجلسات", "Sessions")}
            >
              <Menu />
            </Button>
            {historyFolded && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden lg:inline-flex"
                onClick={() => foldHistory(false)}
                aria-label={c("فتح السجل", "Open history")}
                title={c("فتح السجل", "Open history")}
              >
                <PanelLeftOpen className="rtl:-scale-x-100" />
              </Button>
            )}
            <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink" dir="auto">
              {run
                ? run.claim.text || c("صورة", "Image")
                : `${c("فحص جديد", "New fact-check")} — ${CLAIM_TYPE_NAMES[type ?? "general"][lang === "ar" ? "ar" : "en"]}`}
            </h1>
            {run && (
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-xs",
                  run.claimType === "health"
                    ? "bg-destructive/10 font-medium text-destructive"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {CLAIM_TYPE_NAMES[run.claimType][lang === "ar" ? "ar" : "en"]}
              </span>
            )}
            {run && (
              <span className="hidden rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground sm:inline">
                {run.researchOnly && `${c(OUTPUT_NAMES.research.ar, OUTPUT_NAMES.research.en)} · `}
                {modeName(run.mode, lang === "ar" ? "ar" : "en")}
              </span>
            )}
            {run && ["queued", "running", "paused"].includes(run.status) && (
              <StopButton key={run.id} onStop={() => source.stop(run.id)} />
            )}
            {run?.status === "done" && (
              <Button variant="outline" size="sm" onClick={() => setReviewOpen(true)}>
                <FileText />
                {c("المراجعة", "Review")}
              </Button>
            )}
          </header>

          {!id && (
            <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-10">
              <div className="mb-8 text-center">
                <h2 className="text-3xl font-bold tracking-tight">
                  {type === "health"
                    ? c("ما الادعاء الصحي الذي نتحقق منه؟", "Which health claim are we checking?")
                    : c("ما الذي نتحقق منه اليوم؟", "What are we checking today?")}
                </h2>
                <p className="mt-3 text-sm text-muted-foreground">
                  {c(
                    "الصق ادعاءً أو أرفق صورة. يخطط الوكيل ويجمع الأدلة، ويراجع المراجع كل خطوة.",
                    "Paste a claim or attach an image. The agent plans and gathers evidence; the Reviewer checks every step.",
                  )}
                </p>
              </div>
              <div className="w-full max-w-4xl">
                <Composer
                  claimType={type ?? "general"}
                  onSubmit={start}
                  {...(initialText ? { initialText } : {})}
                />
                <p className="mt-3 text-center text-[11px] text-muted-foreground">
                  {c(
                    "نتائج أولية — القرار النهائي للمدقق.",
                    "Preliminary findings — the fact-checker has the final say.",
                  )}
                </p>
              </div>
            </div>
          )}

          {id && run === null && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
              <p>{c("لم يُعثر على هذه الجلسة.", "This session wasn't found.")}</p>
              <Button variant="outline" asChild>
                <Link to="/check" search={{ type: type ?? "general" }}>
                  {c("فحص جديد", "New fact-check")}
                </Link>
              </Button>
            </div>
          )}

          {run && (
            <div className="min-h-0 flex-1 overflow-y-auto bg-background">
              <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:px-8">
                <div className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-se-sm bg-ink px-4 py-3 text-ink-foreground">
                  {run.claim.imageUrl && (
                    <img
                      src={run.claim.imageUrl}
                      alt={c("الصورة المرفقة", "Attached image")}
                      className="mb-2 max-h-56 rounded-lg object-contain"
                    />
                  )}
                  {run.claim.text && (
                    <p className="whitespace-pre-wrap leading-7" dir="auto">
                      {run.claim.text}
                    </p>
                  )}
                </div>
                {/* Supporting evidence about the image itself, beside (never part of) the verdict */}
                {run.claim.imageUrl && (
                  <ImageChecks claimId={run.id} originalUrl={run.claim.imageUrl} />
                )}
                <PlanCard run={run} />
                {(run.status === "queued" ||
                  run.status === "running" ||
                  run.status === "paused") && (
                  <>
                    <StatusLine run={run} />
                    <RunPause
                      key={run.status} // a new state enables the button again
                      run={run}
                      onPause={() => source.pause(run.id)}
                      onResume={() => source.resume(run.id)}
                    />
                  </>
                )}
                {run.status === "paused" && run.pause && (
                  <PauseCard
                    key={run.pause.id}
                    pause={run.pause}
                    mode={run.mode}
                    researchOnly={run.researchOnly}
                    claimId={run.id}
                    claimImageUrl={run.claim.imageUrl}
                    onAnswer={(a) => source.answer(run.id, a)}
                  />
                )}
                {run.status === "done" && run.researchOnly && (
                  <ResearchCard
                    key={run.id}
                    run={run}
                    onOpenReview={() => setReviewOpen(true)}
                    onVerdict={(label, reason) => source.addVerdict(run.id, label, reason)}
                  />
                )}
                {run.status === "done" && !run.researchOnly && (
                  <VerdictCard run={run} onOpenReview={() => setReviewOpen(true)} />
                )}
                {(run.status === "failed" || run.status === "cancelled") && (
                  <div
                    role="alert"
                    className={cn(
                      "space-y-3 rounded-xl border p-3 text-sm",
                      run.status === "failed"
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "bg-muted text-foreground",
                    )}
                  >
                    <p dir="auto">
                      {run.status === "cancelled"
                        ? c(
                            "أُوقف هذا الفحص قبل صدور حكم.",
                            "This check was stopped before a verdict.",
                          )
                        : (run.error ?? c("فشل الفحص.", "The check failed."))}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restarting}
                      onClick={() => void restart(run.id)}
                    >
                      {restarting
                        ? c("يبدأ من جديد…", "Starting again…")
                        : c("ابدأ الفحص من جديد", "Start again")}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      {c(
                        "يُنشئ فحصاً جديداً بالنص والصورة والإعدادات نفسها (عدا تاريخ الادعاء).",
                        "Creates a new check with the same text, image and settings (except the claim date).",
                      )}
                    </p>
                    {restartError && <p dir="auto">{restartError}</p>}
                  </div>
                )}
                <div ref={bottom} />
              </div>
            </div>
          )}
        </main>

        {/* The review opens as a side sheet; the content area is too narrow for a third column */}
        {run?.status === "done" && (
          <Sheet open={reviewOpen} onOpenChange={setReviewOpen}>
            <SheetContent
              side={reviewSide}
              className="w-full max-w-none p-0 sm:max-w-3xl [&>button]:hidden"
            >
              <SheetTitle className="sr-only">{c("المراجعة", "Review")}</SheetTitle>
              <ReviewPanel run={run} onClose={() => setReviewOpen(false)} />
            </SheetContent>
          </Sheet>
        )}
      </div>
    </TooltipProvider>
  );
}
