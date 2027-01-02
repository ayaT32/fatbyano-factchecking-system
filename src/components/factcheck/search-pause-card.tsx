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
  detectedPanels,
  draftReady,
  foreverBlocks,
  imageReady,
  MIN_BLOCK_REASON,
  newFindings,
  searchAnswer,
  searchPauseInfo,
  siteOf,
  sourceState,
  type ImageDraft,
  type PauseSearch,
  type PauseSource,
  type SearchDraft,
  type SourceState,
} from "@/lib/factcheck/search-pause";
import type { Answer, Mode, Pause, PhotoCheck } from "@/lib/factcheck/types";
import { ImageEditor } from "./image-editor";
import { ImageGallery } from "./image-gallery";
import { PauseFrame } from "./pause-frame";
import { RichText } from "./rich-text";
import { SearchedImage } from "./searched-image";

const LONG_SUMMARY = 220; // characters before a summary is shortened

/** What "don't show again" covers (#53): the page, its site in this claim, or the site in every claim. */
type BlockScope = "page" | "claim" | "forever";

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
  forever,
  onBlockScope,
  onReason,
  photoCheck,
  onPhotoCheck,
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
  /** ... and whether it is blocked for every future claim too (#53) */
  forever: boolean;
  onBlockScope: (scope: BlockScope) => void;
  onReason: (reason: string) => void;
  /** A Facebook/Instagram match: what the fact-checker saw when they opened it (DEFAME #103) */
  photoCheck: PhotoCheck | undefined;
  onPhotoCheck: (check: PhotoCheck | undefined) => void;
}) {
  const scope: BlockScope = blockedSite === undefined ? "page" : forever ? "forever" : "claim";
  const site = blockedSite ?? siteOf(source.url);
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
          {source.needsCheck && (
            // DEFAME can't open Facebook or Instagram, and Google sometimes links the photo to the
            // wrong post: only a person who opens it can tell (DEFAME #103)
            <div className="mt-2 rounded-lg border border-amber-300/60 bg-amber-50/60 p-2 text-xs dark:bg-amber-950/20">
              <p className="leading-5">
                {c(
                  "افتح المنشور: هل يعرض صورة الادعاء نفسها؟ إن لم تُجب تبقى غير مؤكَّدة ولا يُعتمد تاريخها.",
                  "Open the post: does it show the claim's photo? If you don't answer it stays unconfirmed and its date is not used.",
                )}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(
                  [
                    ["same", c("نعم، الصورة نفسها", "Yes, the same photo")],
                    ["not_same", c("لا، ليست الصورة نفسها", "No, not the same photo")],
                  ] as const
                ).map(([value, text]) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={photoCheck === value ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    disabled={busy}
                    aria-pressed={photoCheck === value}
                    onClick={() => onPhotoCheck(photoCheck === value ? undefined : value)}
                  >
                    {text}
                  </Button>
                ))}
              </div>
            </div>
          )}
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
              {(["page", "claim", "forever"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={scope === option}
                  disabled={busy}
                  onClick={() => onBlockScope(option)}
                  className={cn(
                    "rounded-md px-2 py-1",
                    scope === option
                      ? option === "forever"
                        ? "bg-destructive font-medium text-destructive-foreground"
                        : "bg-ink font-medium text-ink-foreground"
                      : "text-muted-foreground hover:text-ink",
                  )}
                >
                  {option === "page" ? (
                    c("هذه الصفحة", "This page")
                  ) : option === "claim" ? (
                    <>
                      {c("الموقع كله في هذا الادعاء", "The whole site, in this claim")}{" "}
                      <bdi>({site})</bdi>
                    </>
                  ) : (
                    c("الموقع في كل الادعاءات", "The site, in every claim")
                  )}
                </button>
              ))}
            </span>
            {scope === "forever" && (
              <p className="w-full text-xs leading-5 text-destructive">
                {c(
                  `سيُحظر ${site} في كل الادعاءات القادمة، لك ولكل الفريق، حتى يُلغى حظره من صفحة «المواقع المحظورة». السبب مطلوب.`,
                  `${site} will be blocked in every future claim, for you and the whole team, until it is unblocked on the "Blocked sites" page. A reason is required.`,
                )}
              </p>
            )}
            <Input
              value={reason}
              onChange={(e) => onReason(e.target.value)}
              disabled={busy}
              maxLength={300}
              dir="auto"
              aria-label={c("سبب الحذف", "Reason for removing")}
              aria-invalid={scope === "forever" && reason.trim().length < MIN_BLOCK_REASON}
              placeholder={
                scope === "forever"
                  ? c("السبب (مطلوب، يراه الفريق)", "Reason (required, the team sees it)")
                  : c("السبب (اختياري، يظهر في التقرير)", "Reason (optional, shown in the report)")
              }
              className={cn(
                "h-8 w-full bg-background text-xs",
                scope === "forever" &&
                  reason.trim().length < MIN_BLOCK_REASON &&
                  "border-destructive",
              )}
            />
          </>
        )}
      </div>
    </li>
  );
}

/** A reverse image search's title (#52): the agent's search of the claim's image, or the
 * fact-checker's own, with the image they chose and how they edited it. */
function ImageSearchTitle({ search, nth }: { search: PauseSearch; nth: number }) {
  const c = useCopy();
  const used = search.searchedWith;
  const photos = search.panels.length;
  if (!used)
    return (
      <>
        {c("بحث الوكيل عن صورة الادعاء", "The agent's search for the claim's image")}
        {photos > 0 && (
          <span className="font-normal">
            {c(
              `: ${photos} صور بحث عن كلٍّ منها على حدة`,
              `: ${photos} photos, each searched on its own`,
            )}
          </span>
        )}
      </>
    );
  const parts = [
    used.base === "original"
      ? c("صورة الادعاء", "the claim's image")
      : c("صورة وجدها البحث", "an image the search found"),
    ...(used.erased > 0
      ? [c(`أُزيل منها ${used.erased} نص`, `${used.erased} text box(es) removed`)]
      : []),
    ...(used.cropped ? [c("مقصوصة", "cropped")] : []),
    ...(used.panels === 0 ? [c("كاملة", "as a whole")] : []),
    ...(used.panels
      ? [c(`${used.panels} صور كلٌّ على حدة`, `${used.panels} photos, each on its own`)]
      : []),
  ];
  return (
    <>
      {c(`بحثك بالصورة رقم ${nth}: `, `Your image search ${nth}: `)}
      <span className="font-normal">{parts.join(c("، ", ", "))}</span>
    </>
  );
}

/** The pause after the search: every search with its sources. The fact-checker picks the sources
 * to keep, and continues, runs their own searches or guides the Planner (DECISIONS.md #46).
 * The same card is the image pause after the reverse image search (#50), where the fact-checker
 * may search again with another image instead. */
export function SearchPauseCard({
  pause,
  mode,
  researchOnly = false,
  claimId,
  claimImageUrl,
  onAnswer,
}: {
  pause: Pause;
  mode: Mode;
  /** The sources go into a summary, not a verdict (#49) */
  researchOnly?: boolean;
  claimId: string;
  claimImageUrl?: string | undefined;
  onAnswer: (answer: Answer) => Promise<void>;
}) {
  const c = useCopy();
  const info = useMemo(() => searchPauseInfo(pause.context), [pause.context]);
  const [draft, setDraft] = useState<SearchDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const card = useRef<HTMLElement>(null);
  const change = (update: Partial<SearchDraft>) => setDraft((d) => ({ ...d, ...update }));
  const isImage = pause.point === "image";
  const canChange = pause.allowed.includes("search");
  const canImage = pause.allowed.includes("image");
  const [image, setImage] = useState<ImageDraft | null>(null);
  const foundImages = info.searches.flatMap((s) => s.images);
  // Image pause (#52): the newest search first, so a search with another image shows its results on top
  const shownSearches = isImage ? [...info.searches].reverse() : info.searches;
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
  const tick = (source: PauseSource, on: boolean) => {
    const site = blockedSiteOf(source, draft);
    change({
      ticks: { ...draft.ticks, [source.number]: on },
      blocked: draft.blocked.filter((n) => n !== source.number),
      blockedSites: draft.blockedSites.filter((s) => !on || s !== site),
      forever: draft.forever.filter((s) => !on || s !== site),
    });
  };
  function blockScope(source: PauseSource, scope: BlockScope) {
    const current = blockedSiteOf(source, draft);
    const site = current ?? siteOf(source.url);
    const others = draft.blockedSites.filter((s) => s !== current);
    change({
      blockedSites: scope === "page" ? others : [...others, site],
      forever: [...draft.forever.filter((s) => s !== site), ...(scope === "forever" ? [site] : [])],
      // Back to "this page": it stays removed; the site's other sources return to what they were
      blocked: draft.blocked.includes(source.number)
        ? draft.blocked
        : [...draft.blocked, source.number],
    });
  }
  // A site blocked for every claim needs its reason (#53)
  const blocksReady = foreverBlocks(info, draft).every((b) => b.reason);

  return (
    <PauseFrame
      ref={card}
      point={isImage ? "image" : "search"}
      title={
        researchOnly && !isImage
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
        draft.choice === null && image === null && blocksReady
          ? () => void send({ ...searchAnswer(info, draft), mode: "auto" })
          : undefined
      }
    >
      {isImage && (
        <p className="mb-2 text-sm leading-6 text-muted-foreground">
          {c(
            "بعد البحث النصي، بحث الوكيل عن صورة الادعاء في الويب. هذه الصفحات والصور التي وجدها.",
            "After the text search, the agent looked for the claim's image on the web. These are the pages and images it found.",
          )}
        </p>
      )}
      {info.imageSearchNext && (
        <p
          role="note"
          className="mb-3 flex items-start gap-2 rounded-lg bg-primary-soft p-3 text-sm leading-6"
        >
          <ImageIcon className="mt-1 size-4 shrink-0 text-primary" />
          {c(
            "البحث العكسي عن صورة الادعاء هو الخطوة التالية: يجري بعد أن تتابع من هنا، ثم يتوقف لتراجع نتائجه، وتستطيع حينها البحث بصورة أخرى أو قصّها أو إزالة نصها.",
            "The reverse image search for the claim's image comes next: it runs once you continue from here, then pauses so you can check its results and search with another image, crop it or remove its text.",
          )}
        </p>
      )}
      {info.imageError && (
        <p
          role="alert"
          className="mb-2 rounded-lg bg-verdict-false/10 p-3 text-sm text-verdict-false"
        >
          {c("تعذّر استخدام الصورة الأخيرة: ", "The last image couldn't be used: ")}
          <bdi>{info.imageError}</bdi>
        </p>
      )}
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

      {shownSearches.map((search) => {
        const sources = info.sources.filter((s) => s.search === search.number);
        const repeated = isImage && search.number > 1;
        const fresh = repeated ? newFindings(info, search) : null;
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
                    <ImageSearchTitle
                      search={search}
                      nth={
                        info.searches.filter((s) => s.searchedWith && s.number <= search.number)
                          .length
                      }
                    />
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
            {fresh && !search.error && (
              <p
                role="status"
                className={cn(
                  "mt-2 rounded-lg p-2.5 text-sm leading-6",
                  fresh.sources + fresh.images.size > 0 ? "bg-primary-soft" : "bg-muted",
                )}
              >
                {fresh.sources + fresh.images.size > 0
                  ? c(
                      `وجد هذا البحث ما لم تجده البحوث السابقة: ${fresh.sources} صفحة جديدة و${fresh.images.size} صورة جديدة (عليها علامة «جديد»).`,
                      `This search found what the earlier ones didn't: ${fresh.sources} new page(s) and ${fresh.images.size} new image(s) (tagged "New").`,
                    )
                  : c(
                      "جرى هذا البحث، لكنه لم يجد صفحات أو صوراً جديدة: نتائجه هي نتائج البحث السابق نفسها.",
                      "This search ran, but found no new pages or images: its results are the same as before.",
                    )}
              </p>
            )}
            {search.panels.length === 0 && search.searched[0] && (
              // The image this search was run with (DEFAME #94)
              <div className="mt-3 flex items-start gap-3">
                <SearchedImage
                  path={search.searched[0].path}
                  alt={c("الصورة التي بُحث بها", "The image searched with")}
                  className="h-28 w-28"
                />
                <p className="text-xs text-muted-foreground">
                  {c("بُحث بهذه الصورة", "Searched with this image")}
                </p>
              </div>
            )}
            {(search.images.length > 0 || search.searched.length > 0) &&
              (search.panels.length > 0
                ? // A collage or screenshot: what was found for each photo (#91)
                  search.panels.map((panel) => {
                    const mine = search.images.filter((i) => i.panel === panel.number);
                    const photo = search.searched.find((s) => s.panel === panel.number);
                    return (
                      <div key={panel.number} className="mt-3">
                        {photo && (
                          <SearchedImage
                            path={photo.path}
                            alt={c(
                              `الصورة ${panel.number} كما بُحث بها`,
                              `Photo ${panel.number} as searched`,
                            )}
                            className="mb-2 h-28 w-28"
                          />
                        )}
                        <p className="text-xs font-semibold">
                          {c(
                            `الصورة ${panel.number} من ${search.panels.length}`,
                            `Photo ${panel.number} of ${search.panels.length}`,
                          )}
                          {panel.label && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              (<bdi>{panel.label}</bdi>)
                            </span>
                          )}
                        </p>
                        {mine.length > 0 ? (
                          <ImageGallery images={mine} {...(fresh ? { fresh: fresh.images } : {})} />
                        ) : (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {c(
                              "لم يُعثر على صور لهذه الصورة.",
                              "No images were found for this photo.",
                            )}
                          </p>
                        )}
                      </div>
                    );
                  })
                : search.images.length > 0 && (
                    <ImageGallery
                      images={search.images}
                      {...(fresh ? { fresh: fresh.images } : {})}
                    />
                  ))}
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
                  forever={draft.forever.includes(blockedSiteOf(source, draft) ?? "")}
                  onBlockScope={(scope) => blockScope(source, scope)}
                  onReason={(reason) =>
                    change({ reasons: { ...draft.reasons, [source.number]: reason } })
                  }
                  photoCheck={draft.photoChecks[source.number]}
                  onPhotoCheck={(check) => {
                    const { [source.number]: _, ...others } = draft.photoChecks;
                    change({ photoChecks: check ? { ...others, [source.number]: check } : others });
                  }}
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
        {isImage ? (
          canImage ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={image !== null}
                  disabled={busy}
                  onClick={() =>
                    setImage(image ? null : { base: foundImages[0]?.url ?? "original", erase: [] })
                  }
                  className={cn(
                    "rounded-xl border px-3 py-2 text-start text-sm font-medium transition",
                    image ? "border-primary bg-primary-soft" : "hover:border-primary/50",
                  )}
                >
                  {c("ابحث بصورة أخرى", "Search with another image")}
                </button>
                <span className="text-xs text-muted-foreground">
                  {c(
                    `مرات البحث بصورة أخرى المتبقية: ${info.imageChangesLeft}`,
                    `Image searches left: ${info.imageChangesLeft}`,
                  )}
                </span>
              </div>
              {image && (
                <>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {c(
                      "يبقى الادعاء عن صورته الأصلية؛ الصورة الجديدة للبحث فقط، ويُذكر ذلك في التقرير.",
                      "The claim stays about its original image; the new one is only searched with, and the report says so.",
                    )}
                  </p>
                  <ImageEditor
                    claimId={claimId}
                    claimImageUrl={claimImageUrl}
                    images={foundImages}
                    detected={detectedPanels(info)}
                    value={image}
                    busy={busy}
                    onChange={setImage}
                  />
                </>
              )}
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              {c(
                "استُخدمت مرات البحث بصورة أخرى كلها. اختر المصادر وتابع.",
                "All image searches have been used. Pick the sources and continue.",
              )}
            </p>
          )
        ) : canChange ? (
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

        {draft.choice === null && image === null && kept === 0 && (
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
          disabled={
            busy ||
            (image
              ? !imageReady(image, detectedPanels(info)) || !blocksReady
              : !draftReady(info, draft))
          }
          onClick={() => void send(searchAnswer(info, draft, image))}
        >
          {image
            ? c("ابحث بهذه الصورة", "Search with this image")
            : draft.choice === "search"
              ? c(`ابحث (${queries.length})`, `Search (${queries.length})`)
              : draft.choice === "feedback"
                ? c("ابحث بتوجيهي", "Search with my guidance")
                : c(
                    `تابع بالمصادر المحددة (${kept})`,
                    `Continue with the ticked sources (${kept})`,
                  )}
        </Button>
        {image && !imageReady(image, detectedPanels(info)) && (
          <span className="ms-3 text-xs text-muted-foreground">
            {c(
              "صورة الادعاء بُحث عنها كما هي: قصّها أو امسح نصاً أو غيّر صورها، أو اختر صورة أخرى.",
              "The claim's image was already searched as it is: crop it, remove text, change its photos, or choose another image.",
            )}
          </span>
        )}
        {(draft.choice !== null || image) && (
          <span className="ms-3 text-xs text-muted-foreground">
            {c(`المصادر المحددة: ${kept}`, `Ticked sources: ${kept}`)}
          </span>
        )}
      </div>
    </PauseFrame>
  );
}
