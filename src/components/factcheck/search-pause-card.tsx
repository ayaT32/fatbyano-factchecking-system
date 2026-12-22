import { useEffect, useMemo, useRef, useState } from "react";
import { Ban, ExternalLink, ImageIcon, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { quoteLink } from "@/lib/factcheck/names";
import {
  EMPTY_DRAFT,
  MAX_QUERIES,
  draftQueries,
  blockedSiteOf,
  draftReady,
  searchAnswer,
  searchPauseInfo,
  siteOf,
  sourceState,
  type PauseSource,
  type SearchDraft,
  type SourceState,
} from "@/lib/factcheck/search-pause";
import type { Answer, Mode, Pause } from "@/lib/factcheck/types";
import { ImageGallery } from "./image-gallery";
import { PauseFrame } from "./pause-frame";
import { RichText } from "./rich-text";

const LONG_SUMMARY = 220; // characters before a summary is shortened

function useCopy() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === "ar" ? ar : en);
}

function SourceItem({
  researchOnly,
  source,
  state,
  reason,
  busy,
  onTick,
  onBlock,
  blockedSite,
  onBlockSite,
  onReason,
}: {
  researchOnly: boolean;
  source: PauseSource;
  state: SourceState;
  reason: string;
  busy: boolean;
  onTick: (on: boolean) => void;
  onBlock: () => void;
  /** The blocked site this source is from, if any */
  blockedSite: string | undefined;
  onBlockSite: (on: boolean) => void;
  onReason: (reason: string) => void;
}) {
  const c = useCopy();
  const [open, setOpen] = useState(false);
  const name = source.title || source.publisher || source.url;
  const id = `pause-source-${source.number}`;
  const badge = "rounded bg-muted px-1.5";
  return (
    <li
      className={cn(
        "rounded-xl border p-3 transition-colors",
        state === "kept" ? "bg-background/60" : "border-dashed bg-muted/40",
      )}
    >
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          className="mt-1"
          checked={state === "kept"}
          disabled={busy}
          onCheckedChange={(on) => onTick(on === true)}
        />
        <div className="min-w-0 flex-1">
          {/* The box says it to screen readers */}
          <p
            aria-hidden
            className={cn(
              "text-xs font-semibold leading-6",
              state === "kept" ? "text-verdict-true" : "text-muted-foreground",
            )}
          >
            {state === "kept"
              ? researchOnly
                ? c("يُستخدم في الملخص", "Used in the summary")
                : c("يُستخدم في الحكم", "Used for the verdict")
              : researchOnly
                ? c("لا يُستخدم في الملخص", "Not used in the summary")
                : c("لا يُستخدم في الحكم", "Not used for the verdict")}
          </p>
          <div className="flex items-start gap-2">
            <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm font-medium">
              <bdi className="break-words">{name}</bdi>
            </label>
            <a
              href={source.quote ? quoteLink(source.url, source.quote) : source.url}
              target="_blank"
              rel="noreferrer"
              aria-label={c(`افتح المصدر: ${name}`, `Open the source: ${name}`)}
              className="mt-0.5 shrink-0 text-muted-foreground hover:text-primary"
            >
              <ExternalLink className="size-4" />
            </a>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
            {source.publisher && (
              <span className="font-medium text-ink/80" dir="auto">
                {source.publisher}
              </span>
            )}
            {source.date && <span dir="ltr">{source.date}</span>}
            {source.credibility !== undefined && (
              <span
                className={cn(
                  "rounded px-1.5",
                  source.credibility < 0.4 ? "bg-verdict-false/10 text-verdict-false" : "bg-muted",
                )}
              >
                {c("الموثوقية", "Credibility")} {Math.round(source.credibility * 100)}%
              </span>
            )}
            {source.stance && (
              <span className={badge}>
                {source.stance === "refutes"
                  ? c("ينفي", "Refutes")
                  : source.stance === "supports"
                    ? c("يؤيد", "Supports")
                    : c("سياق", "Context")}
              </span>
            )}
            {source.imageMatch && (
              <span className={badge}>
                {source.imageMatch === "exact"
                  ? c("الصورة نفسها", "Same image")
                  : c("صورة مشابهة جزئياً", "Partly matching image")}
              </span>
            )}
            {source.snippetOnly && (
              <span className={badge}>{c("من المقتطف فقط", "Snippet only")}</span>
            )}
            {source.seenOnly && (
              <span className={badge}>
                {c("الصورة ظهرت هنا، لم تُقرأ الصفحة", "Image seen here, page not read")}
              </span>
            )}
          </div>
          {source.summary && (
            <p
              dir="auto"
              className={cn(
                "mt-1.5 break-words text-sm leading-6 text-muted-foreground",
                !open && "line-clamp-3",
              )}
            >
              {source.summary}
            </p>
          )}
          {open && source.quote && (
            <blockquote
              dir="auto"
              className="mt-2 border-s-2 border-primary/50 ps-3 text-sm leading-6"
            >
              «{source.quote}»
            </blockquote>
          )}
          {(source.summary.length > LONG_SUMMARY || source.quote) && (
            <button
              type="button"
              className="mt-1 text-xs font-medium text-primary hover:underline"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? c("أقل", "Less") : c("المزيد", "More")}
            </button>
          )}
        </div>
      </div>
      <div
        className={cn(
          "mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 ps-7 text-xs",
          state === "kept" && "hidden",
        )}
      >
        {state === "replaced" && (
          <button
            type="button"
            disabled={busy}
            onClick={onBlock}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-destructive"
          >
            <Ban className="size-3.5" />
            {c("لا تُظهره مجدداً", "Don't show again")}
          </button>
        )}
        {state === "removed" && (
          <>
            <span className="font-medium text-muted-foreground">
              {c("لا تُظهر مجدداً:", "Don't show again:")}
            </span>
            <span
              role="radiogroup"
              aria-label={c("ما الذي لا يظهر مجدداً؟", "What not to show again")}
              className="inline-flex max-w-full flex-wrap rounded-lg border bg-background p-0.5"
            >
              {[false, true].map((whole) => (
                <button
                  key={String(whole)}
                  type="button"
                  role="radio"
                  aria-checked={(blockedSite !== undefined) === whole}
                  disabled={busy}
                  onClick={() => onBlockSite(whole)}
                  className={cn(
                    "rounded-md px-2 py-1",
                    (blockedSite !== undefined) === whole
                      ? "bg-ink font-medium text-ink-foreground"
                      : "text-muted-foreground hover:text-ink",
                  )}
                >
                  {whole ? (
                    <>
                      {c("الموقع كله", "The whole site")}{" "}
                      <bdi>({blockedSite ?? siteOf(source.url)})</bdi>
                    </>
                  ) : (
                    c("هذه الصفحة", "This page")
                  )}
                </button>
              ))}
            </span>
            <Input
              value={reason}
              onChange={(e) => onReason(e.target.value)}
              disabled={busy}
              maxLength={300}
              dir="auto"
              aria-label={c("سبب الحذف", "Reason for removing")}
              placeholder={c(
                "السبب (اختياري، يظهر في التقرير)",
                "Reason (optional, shown in the report)",
              )}
              className="h-8 w-full bg-background text-xs"
            />
          </>
        )}
      </div>
    </li>
  );
}

/** The pause after the search: every search with its sources. The fact-checker picks the sources
 * to keep, and continues, runs their own searches or guides the Planner (DECISIONS.md #46). */
export function SearchPauseCard({
  pause,
  mode,
  researchOnly = false,
  onAnswer,
}: {
  pause: Pause;
  mode: Mode;
  /** The sources go into a summary, not a verdict (#49) */
  researchOnly?: boolean;
  onAnswer: (answer: Answer) => Promise<void>;
}) {
  const c = useCopy();
  const info = useMemo(() => searchPauseInfo(pause.context), [pause.context]);
  const [draft, setDraft] = useState<SearchDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const card = useRef<HTMLElement>(null);
  const change = (update: Partial<SearchDraft>) => setDraft((d) => ({ ...d, ...update }));
  const canChange = pause.allowed.includes("search");
  const queries = draftQueries(info, draft);
  const tooMany = queries.length > MAX_QUERIES;
  const kept = info.sources.filter((s) => sourceState(s, info, draft) === "kept").length;

  // The list is long: start reading at its top, not at the buttons
  useEffect(() => {
    void card.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, []);

  async function send(answer: Answer) {
    setBusy(true);
    setError("");
    try {
      await onAnswer(answer);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const choose = (choice: "search" | "feedback") =>
    change({
      choice: draft.choice === choice ? null : choice,
      added:
        choice === "search" && !draft.added.length && !info.searches.some((s) => s.type === "text")
          ? [""]
          : draft.added,
    });
  const tick = (source: PauseSource, on: boolean) =>
    change({
      ticks: { ...draft.ticks, [source.number]: on },
      blocked: draft.blocked.filter((n) => n !== source.number),
      blockedSites: draft.blockedSites.filter((s) => !on || s !== blockedSiteOf(source, draft)),
    });
  function blockSite(source: PauseSource, on: boolean) {
    const others = draft.blockedSites.filter((s) => s !== blockedSiteOf(source, draft));
    change({
      blockedSites: on ? [...others, siteOf(source.url)] : others,
      // Back to "this page": it stays removed; the site's other sources return to what they were
      blocked: draft.blocked.includes(source.number)
        ? draft.blocked
        : [...draft.blocked, source.number],
    });
  }

  return (
    <PauseFrame
      ref={card}
      point="search"
      title={
        researchOnly
          ? {
              ar: "راجع نتائج البحث قبل تلخيصها",
              en: "Check the search results before the summary",
            }
          : undefined
      }
      mode={mode}
      busy={busy}
      error={error}
      onFinish={
        draft.choice === null
          ? () => void send({ ...searchAnswer(info, draft), mode: "auto" })
          : undefined
      }
    >
      <p className="text-sm leading-6 text-muted-foreground">
        {researchOnly
          ? c(
              "هذه المصادر التي وجدها البحث. اختر ما يدخل في الملخص:",
              "These are the sources the search found. Choose what goes into the summary:",
            )
          : c(
              "هذه المصادر التي وجدها البحث، قبل تحليلها. اختر ما يُبنى عليه الحكم:",
              "These are the sources the search found, before they are analysed. Choose what the verdict rests on:",
            )}
      </p>
      <ul className="mt-2 space-y-1 text-sm leading-6">
        <li className="flex items-center gap-2">
          <Checkbox checked aria-hidden tabIndex={-1} className="pointer-events-none" />
          {researchOnly
            ? c(
                "عليه علامة: يُستخدم في الملخص. كل المصادر محددة في البداية.",
                "Ticked: used in the summary. Every source starts ticked.",
              )
            : c(
                "عليه علامة: يُستخدم في الحكم. كل المصادر محددة في البداية.",
                "Ticked: used for the verdict. Every source starts ticked.",
              )}
        </li>
        <li className="flex items-center gap-2">
          <Checkbox checked={false} aria-hidden tabIndex={-1} className="pointer-events-none" />
          {researchOnly
            ? c(
                "بلا علامة: لا يُستخدم، ولا يقرؤه الوكيل.",
                "Unticked: not used. The agent doesn't read it.",
              )
            : c(
                "بلا علامة: لا يُستخدم، ولا يقرؤه الوكيل ولا المراجع.",
                "Unticked: not used. Neither the agent nor the Reviewer reads it.",
              )}
        </li>
      </ul>
      {info.noNewSearches && (
        <p role="note" className="mt-3 rounded-lg bg-muted p-3 text-sm">
          {c(
            "لم يقترح المخطط أي بحث جديد بناءً على توجيهك.",
            "The Planner proposed no new searches for your guidance.",
          )}
        </p>
      )}

      {info.searches.map((search) => {
        const sources = info.sources.filter((s) => s.search === search.number);
        const Icon = search.type === "image" ? ImageIcon : Search;
        const editing = draft.choice === "search" && search.type === "text";
        const reworded = queries.some((q) => "replaces" in q && q.replaces === search.number);
        return (
          <section key={search.number} className="mt-5">
            <div className="flex items-start gap-2">
              <Icon className="mt-1 size-4 shrink-0 text-ink" />
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold leading-6">
                  {search.type === "image" ? (
                    c("بحث عكسي عن الصورة", "Reverse image search")
                  ) : (
                    <bdi className="break-words">{search.query}</bdi>
                  )}{" "}
                  <span className="whitespace-nowrap text-xs font-normal text-muted-foreground">
                    ({c(`المصادر: ${sources.length}`, `${sources.length} source(s)`)})
                  </span>
                </h4>
                {editing && (
                  <Input
                    value={draft.edits[search.number] ?? search.query}
                    onChange={(e) =>
                      change({ edits: { ...draft.edits, [search.number]: e.target.value } })
                    }
                    disabled={busy}
                    maxLength={300}
                    dir="auto"
                    aria-label={c(
                      `أعد صياغة البحث ${search.number}`,
                      `Reword search ${search.number}`,
                    )}
                    className="mt-1.5 bg-background"
                  />
                )}
              </div>
            </div>
            {search.error ? (
              <p className="mt-2 text-sm text-destructive" dir="auto">
                {c("فشل هذا البحث: ", "This search failed: ")}
                <bdi>{search.error}</bdi>
              </p>
            ) : (
              sources.length === 0 && (
                <p className="mt-2 text-sm text-muted-foreground">
                  {search.dropped > 0
                    ? c(
                        "اخترتَ عدم استخدام مصادر هذا البحث.",
                        "You chose not to use this search's sources.",
                      )
                    : search.images.length > 0
                      ? c(
                          "لم تُوجد صفحات تُستخدم مصدراً، لكن وُجدت هذه الصور:",
                          "No pages to use as sources, but these images were found:",
                        )
                      : c("لم يُعثر على مصدر مفيد.", "No useful source was found.")}
                </p>
              )
            )}
            {search.images.length > 0 && <ImageGallery images={search.images} />}
            {reworded && sources.length > 0 && (
              <p role="note" className="mt-2 rounded-lg bg-primary-soft p-2.5 text-sm leading-6">
                {c(
                  "غيّرتَ كلمات هذا البحث، فأُزيلت العلامة عن نتائجه القديمة. ضع علامة على ما تريد إبقاءه.",
                  "You changed this search's words, so its old results were unticked. Tick any you want to keep.",
                )}
              </p>
            )}
            <ul className="mt-2 space-y-2">
              {sources.map((source) => (
                <SourceItem
                  researchOnly={researchOnly}
                  key={source.number}
                  source={source}
                  state={sourceState(source, info, draft)}
                  reason={draft.reasons[source.number] ?? ""}
                  busy={busy}
                  onTick={(on) => tick(source, on)}
                  onBlock={() => change({ blocked: [...draft.blocked, source.number] })}
                  blockedSite={blockedSiteOf(source, draft)}
                  onBlockSite={(on) => blockSite(source, on)}
                  onReason={(reason) =>
                    change({ reasons: { ...draft.reasons, [source.number]: reason } })
                  }
                />
              ))}
            </ul>
          </section>
        );
      })}

      {info.tools.length > 0 && (
        <section className="mt-5">
          <h4 className="text-sm font-semibold">
            {c("نتائج أدوات الصورة", "What the image tools found")}
          </h4>
          <ul className="mt-2 space-y-2">
            {info.tools.map((tool, i) => (
              <li key={i} className="rounded-xl border bg-background/60 p-3">
                <RichText text={tool.action} className="text-sm" />
                <RichText
                  text={tool.result}
                  className="mt-1 text-sm leading-6 text-muted-foreground"
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 border-t pt-4">
        {canChange ? (
          <>
            <div role="radiogroup" className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["search", c("بحث بكلماتي", "My own searches")],
                  ["feedback", c("وجّه المخطط", "Guide the Planner")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={draft.choice === value}
                  disabled={busy}
                  onClick={() => choose(value)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-start text-sm font-medium transition",
                    draft.choice === value
                      ? "border-primary bg-primary-soft"
                      : "hover:border-primary/50",
                  )}
                >
                  {label}
                </button>
              ))}
              <span className="text-xs text-muted-foreground">
                {c(
                  `مرات تغيير البحث المتبقية: ${info.changesLeft}`,
                  `Search changes left: ${info.changesLeft}`,
                )}
              </span>
            </div>
            {draft.choice === "search" && (
              <div className="mt-3 space-y-2">
                <p className="text-xs leading-5 text-muted-foreground">
                  {c(
                    "عدّل كلمات أي بحث في مكانه أعلاه، أو أضف بحثاً جديداً.",
                    "Edit a search's words in its place above, or add a new one.",
                  )}
                </p>
                {draft.added.map((text, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      value={text}
                      onChange={(e) =>
                        change({ added: draft.added.map((t, j) => (j === i ? e.target.value : t)) })
                      }
                      disabled={busy}
                      maxLength={300}
                      dir="auto"
                      aria-label={c(`بحث جديد ${i + 1}`, `New search ${i + 1}`)}
                      placeholder={c("كلمات البحث الجديد", "Words of the new search")}
                      className="bg-background"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={c("إزالة هذا البحث", "Remove this search")}
                      onClick={() => change({ added: draft.added.filter((_, j) => j !== i) })}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                {draft.added.length < MAX_QUERIES && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => change({ added: [...draft.added, ""] })}
                  >
                    <Plus />
                    {c("أضف بحثاً", "Add a search")}
                  </Button>
                )}
                {tooMany && (
                  <p role="alert" className="text-sm text-destructive">
                    {c(
                      `الحد الأقصى ${MAX_QUERIES} عمليات بحث في المرة.`,
                      `At most ${MAX_QUERIES} searches at a time.`,
                    )}
                  </p>
                )}
              </div>
            )}
            {draft.choice === "feedback" && (
              <Textarea
                value={draft.guidance}
                onChange={(e) => change({ guidance: e.target.value })}
                disabled={busy}
                maxLength={4000}
                dir="auto"
                aria-label={c("توجيهك للمخطط", "Your guidance for the Planner")}
                placeholder={c(
                  "مثال: ابحث عن بيانات رسمية من عام 2019",
                  "Example: look for official statements from 2019",
                )}
                className="mt-3 min-h-20 bg-background"
              />
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            {c(
              "استُخدمت مرات تغيير البحث كلها. اختر المصادر وتابع.",
              "All search changes have been used. Pick the sources and continue.",
            )}
          </p>
        )}

        {draft.choice === null && kept === 0 && (
          <p role="note" className="mt-3 text-sm text-destructive">
            {researchOnly
              ? c("لن يبقى أي مصدر يمكن تلخيصه.", "No source is left to summarise.")
              : c(
                  "لن يبقى أي مصدر: سيكون الحكم على الأرجح «معلومات غير كافية».",
                  "No source is left: the verdict will most likely be NEI.",
                )}
          </p>
        )}
        <Button
          className="mt-3"
          disabled={busy || !draftReady(info, draft)}
          onClick={() => void send(searchAnswer(info, draft))}
        >
          {draft.choice === "search"
            ? c(`ابحث (${queries.length})`, `Search (${queries.length})`)
            : draft.choice === "feedback"
              ? c("ابحث بتوجيهي", "Search with my guidance")
              : c(`تابع بالمصادر المحددة (${kept})`, `Continue with the ticked sources (${kept})`)}
        </Button>
        {draft.choice !== null && (
          <span className="ms-3 text-xs text-muted-foreground">
            {c(`المصادر المحددة: ${kept}`, `Ticked sources: ${kept}`)}
          </span>
        )}
      </div>
    </PauseFrame>
  );
}
