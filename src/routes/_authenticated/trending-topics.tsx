/**
 * Trending Topics dashboard (DECISIONS.md #46; DEFAME DECISIONS.md #72): topics getting more
 * attention over the past day in news sites' feeds and Google searches (the default, #62), or in
 * GDELT's monitored online news over a past day, week, month or custom range.
 * It measures attention only: no claim is classified, nothing is judged true or false, and
 * popularity is never shown as evidence. One short list (#66): every row names its own signal, and
 * the numbers of different signals are never merged or ranked against each other.
 */
import { CountrySelect } from "@/components/country-select";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataState, useCopy } from "@/components/desk-ui";
import { useI18n } from "@/lib/i18n";
import { pageMeta } from "@/lib/desk";
import { ALL, saveFilters, savedFilters, type TrendFilters } from "@/lib/trending/filters";
import { refreshTrends } from "@/lib/trending/server.functions";
import { SOURCE_COUNTRIES, countryName } from "@/lib/trending/countries";
import { useTrendSnapshot } from "@/lib/trending/snapshots";
import {
  WINDOWS,
  formatChange,
  onePerSource,
  sortTopics,
  type TrendSearch,
  type TrendSnapshot,
  type TrendSort,
  type TrendSource,
  type TrendTopic,
  type TrendWindow,
} from "@/lib/trending/types";

export const Route = createFileRoute("/_authenticated/trending-topics")({
  head: () =>
    pageMeta(
      "Trending topics",
      "Topics getting more attention in monitored online news. Attention only, not evidence.",
    ),
  component: TrendingTopicsPage,
});

function TrendingTopicsPage() {
  const c = useCopy();
  const { lang } = useI18n();
  const refresh = useServerFn(refreshTrends);
  const [saved] = useState(savedFilters);
  const [chosenWin, setWin] = useState<TrendWindow>(saved.win);
  const [chosenCountry, setCountry] = useState<string>(saved.country);
  const [language, setLanguage] = useState<string>(saved.language);
  const [source, setSource] = useState<TrendSource>(saved.source);
  const [chosenSort, setSort] = useState<TrendSort>(saved.sort);
  const [from, setFrom] = useState(saved.from);
  const [to, setTo] = useState(saved.to);
  const [answer, setAnswer] = useState<{
    key: string;
    snapshotId: string;
    previousId: string | null;
  } | null>(null);
  // Feeds hold recent items only: the past 24 hours, and no change over time. The other choices are
  // kept for when the user goes back to GDELT.
  const feeds = source === "feeds";
  // a country the source does not have is kept for the other source too
  const country = SOURCE_COUNTRIES[source].includes(chosenCountry) ? chosenCountry : ALL;
  const countryLabel = feeds
    ? c("بلد البحث في Google", "Google searches' country")
    : c("بلد المصادر", "Outlets' country");
  const win: TrendWindow = feeds ? "24h" : chosenWin;
  const sort: TrendSort = feeds && chosenSort === "news_increase" ? "news_volume" : chosenSort;
  // an answer for other filters (e.g. the slower source) must not be shown for these
  const key = [source, win, country, language].join("|");

  const ask = useMutation({
    mutationFn: ({ force }: { force: boolean; key: string }) =>
      refresh({
        data: {
          source,
          window: win,
          ...(win === "custom" && from && to
            ? {
                start: new Date(`${from}T00:00:00Z`).toISOString(),
                end: new Date(`${to}T23:59:59Z`).toISOString(),
              }
            : {}),
          ...(country !== ALL ? { country } : {}),
          ...(language !== ALL ? { language: language as "ar" | "en" } : {}),
          force,
        },
      }),
    onSuccess: (result, asked) =>
      setAnswer({
        key: asked.key,
        snapshotId: result.snapshotId,
        previousId: result.previousId,
      }),
  });
  const { mutate } = ask;
  const load = useCallback((force: boolean) => mutate({ force, key }), [mutate, key]);

  // Opening the page or changing a filter asks DEFAME, which answers with the topics it kept for
  // 24 hours; only the refresh button collects them again before that (DECISIONS.md #61)
  useEffect(() => {
    if (win !== "custom") load(false);
  }, [win, load]);
  // a custom range is shown on "Show", and again when the user comes back to the page
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (win === "custom" && saved.from && saved.to) load(false);
  }, [saved, win, load]);
  useEffect(
    () =>
      saveFilters({
        source,
        win: chosenWin,
        country: chosenCountry,
        language,
        sort: chosenSort,
        from,
        to,
      } as TrendFilters),
    [source, chosenWin, chosenCountry, language, chosenSort, from, to],
  );

  const current = answer?.key === key ? answer : null;
  const latest = useTrendSnapshot(current?.snapshotId ?? null).data;
  const previous = useTrendSnapshot(current?.previousId ?? null).data;
  // While a refresh runs, or if it failed, the last good topics stay on the page
  const refreshState =
    latest && previous && latest.id !== previous.id
      ? latest.status === "running"
        ? "running"
        : latest.status === "failed"
          ? "failed"
          : null
      : null;
  const snapshot = refreshState ? previous : latest;
  const topics = useMemo(() => sortTopics(snapshot?.topics ?? [], sort), [snapshot, sort]);
  const running = snapshot?.status === "running";
  const busy = ask.isPending || latest?.status === "running";
  const fmt = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === "ar" ? "ar" : "en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";

  const windowLabel: Record<TrendWindow, string> = {
    "24h": c("آخر 24 ساعة", "Past 24 hours"),
    "7d": c("آخر 7 أيام", "Past 7 days"),
    "30d": c("آخر 30 يومًا", "Past 30 days"),
    custom: c("فترة مخصصة", "Custom range"),
  };

  return (
    <div>
      <PageHeader
        eyebrow={c("رصد الاهتمام في الأخبار والبحث", "ATTENTION IN NEWS AND SEARCHES")}
        title={c("المواضيع الرائجة", "Trending topics")}
        actions={
          <Button onClick={() => load(true)} disabled={busy}>
            <RefreshCw className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
            {c("تحديث الآن", "Refresh now")}
          </Button>
        }
      />

      <p className="mb-6 text-sm text-muted-foreground">
        {c("الانتشار ليس دليلًا على الصحة.", "Popularity is not evidence.")}
        {snapshot?.collected_at && (
          <>
            {" "}
            {c("آخر تحديث:", "Last refresh:")} <bdi>{fmt(snapshot.collected_at)}</bdi>
          </>
        )}
      </p>

      <div
        className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        role="group"
        aria-label={c("عوامل التصفية", "Filters")}
      >
        <Filter label={c("الفترة", "Time window")}>
          <Select value={win} onValueChange={(v) => setWin(v as TrendWindow)}>
            <SelectTrigger className="bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(feeds ? (["24h"] as const) : WINDOWS).map((w) => (
                <SelectItem key={w} value={w}>
                  {windowLabel[w]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Filter>
        <Filter label={countryLabel}>
          <CountrySelect
            source={source}
            value={country}
            onChange={setCountry}
            all={{
              value: ALL,
              name: feeds
                ? c("كل البلدان العربية المتاحة", "All available Arab countries")
                : c("كل البلدان", "All countries"),
            }}
            label={countryLabel}
          />
        </Filter>
        <Filter label={c("اللغة", "Language")}>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger className="bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ar">{c("العربية", "Arabic")}</SelectItem>
              <SelectItem value="en">{c("الإنجليزية", "English")}</SelectItem>
              <SelectItem value={ALL}>{c("العربية والإنجليزية", "Arabic and English")}</SelectItem>
            </SelectContent>
          </Select>
        </Filter>
        <Filter label={c("المصدر", "Source")}>
          <Select value={source} onValueChange={(v) => setSource(v as TrendSource)}>
            <SelectTrigger className="bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="feeds">
                {c("مواقع الأخبار وبحث Google", "News sites and Google searches")}
              </SelectItem>
              <SelectItem value="gdelt">{c("GDELT (أبطأ)", "GDELT (slower)")}</SelectItem>
            </SelectContent>
          </Select>
        </Filter>
        <Filter label={c("الترتيب", "Sort by")}>
          <Select value={sort} onValueChange={(v) => setSort(v as TrendSort)}>
            <SelectTrigger className="bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {!feeds && (
                <SelectItem value="news_increase">
                  {c("أكبر زيادة في التغطية الإخبارية", "Most increased news coverage")}
                </SelectItem>
              )}
              <SelectItem value="news_volume">
                {c("أكبر عدد من المقالات", "Most news articles")}
              </SelectItem>
              <SelectItem value="latest">{c("الأحدث ظهورًا", "Most recently seen")}</SelectItem>
            </SelectContent>
          </Select>
        </Filter>
      </div>

      {win === "custom" && (
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <Filter label={c("من (UTC)", "From (UTC)")}>
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="bg-card"
            />
          </Filter>
          <Filter label={c("إلى (UTC)", "To (UTC)")}>
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="bg-card"
            />
          </Filter>
          <Button
            variant="outline"
            disabled={!from || !to || ask.isPending}
            onClick={() => load(false)}
          >
            <Search />
            {c("عرض", "Show")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {c(
              "حتى 31 يومًا ضمن آخر 90 يومًا (حدّ GDELT).",
              "Up to 31 days within the last 90 days (GDELT's limit).",
            )}
          </p>
        </div>
      )}

      {ask.error ? (
        <DataState error={ask.error} retry={() => load(false)} />
      ) : !snapshot ? (
        <DataState loading />
      ) : (
        <>
          {refreshState && (
            <p
              role="status"
              className="mb-6 flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm"
            >
              {refreshState === "running" ? (
                <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
              ) : (
                <AlertTriangle className="size-4 shrink-0 text-destructive" />
              )}
              {refreshState === "running"
                ? c(
                    "يجري جمع مواضيع جديدة. تبقى المواضيع المحفوظة معروضة حتى ذلك الحين.",
                    "Collecting new topics. The saved topics stay here until then.",
                  )
                : c(
                    "تعذّر التحديث، لذا تُعرض آخر مواضيع محفوظة. حاول مرة أخرى لاحقًا.",
                    "The refresh failed, so the last saved topics are shown. Try again later.",
                  )}
            </p>
          )}
          {running ? (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              {feeds
                ? c(
                    "يجري جمع المواضيع. يستغرق ذلك عادةً أقل من دقيقة.",
                    "Collecting topics. This usually takes less than a minute.",
                  )
                : c(
                    "يجري جمع المواضيع. يسمح GDELT بطلب واحد كل بضع ثوانٍ، لذا قد يستغرق ذلك بضع دقائق.",
                    "Collecting topics. GDELT allows one request every few seconds, so this can take a few minutes.",
                  )}
            </div>
          ) : snapshot.status === "failed" ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 p-4 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span dir="auto">
                {feeds
                  ? c(
                      "تعذّرت قراءة المصادر. تحقق من الإنترنت ثم حاول مرة أخرى.",
                      "The sources could not be read. Check the internet connection and try again.",
                    )
                  : snapshot.error || c("فشل التحديث.", "The refresh failed.")}
              </span>
            </div>
          ) : (
            <TopicList snapshot={snapshot} topics={topics} />
          )}

          {!running && <About snapshot={snapshot} fmt={fmt} />}
        </>
      )}
    </div>
  );
}

const searches = (n: number, c: (ar: string, en: string) => string) =>
  n ? c(`أكثر من ${n.toLocaleString("en")} بحث`, `${n.toLocaleString("en")}+ searches`) : "";

/** News topics and Google searches in one list, up to 30 (#66). */
function TopicList({ snapshot, topics }: { snapshot: TrendSnapshot; topics: TrendTopic[] }) {
  const c = useCopy();
  const { lang } = useI18n();
  const google = snapshot.sources.find((s) => s.source === "google_trends");
  const rows = onePerSource(
    topics.map((topic) => <TopicRow key={`${topic.title_en}-${topic.first_seen}`} topic={topic} />),
    (google?.items ?? []).map((s) => <SearchRow key={`g-${s.query}`} search={s} />),
  );
  return (
    <>
      {google?.status === "failed" && (
        <Note>
          {c(
            "تعذّرت قراءة بحث Google الآن. حاول مرة أخرى بعد نصف ساعة.",
            "Google searches could not be read for now. Try again in half an hour.",
          )}
        </Note>
      )}
      {google?.status === "not_available" && (
        <Note>
          {c(
            `لا توفّر Google عمليات البحث الرائجة لهذا البلد (${countryName(snapshot.country ?? "", lang)})، لذا تُعرض الأخبار عنه فقط.`,
            `Google has no trending searches for this country (${countryName(snapshot.country ?? "", lang)}), so only news about it is shown.`,
          )}
        </Note>
      )}
      {snapshot.sources.some((s) => s.source === "news_feeds" && s.status === "failed") && (
        <Note>{c("تعذّر جمع مواضيع الأخبار.", "News topics could not be collected.")}</Note>
      )}
      {rows.length > 0 ? (
        <ul className="divide-y rounded-xl border border-border bg-card">{rows}</ul>
      ) : (
        <DataState
          empty={c(
            "لم تُجمَع مواضيع لهذه الفلاتر والفترة.",
            "No topics were collected for these filters and dates.",
          )}
        />
      )}
    </>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-4 text-sm text-muted-foreground">{children}</p>
);

/** One line per topic: its title, its source and one or two numbers. A click shows the rest. */
function Row({
  icon,
  source,
  title,
  facts,
  children,
}: {
  icon: React.ReactNode;
  source: string;
  title: string;
  facts: string[];
  children: React.ReactNode;
}) {
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold leading-7">
              <bdi>{title}</bdi>
            </span>
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              {icon}
              {[source, ...facts].filter(Boolean).join(" · ")}
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="space-y-2 px-4 pb-4 text-sm leading-7 text-muted-foreground">
          {children}
        </div>
      </details>
    </li>
  );
}

function Links({ items }: { items: { url: string; title: string; site: string }[] }) {
  return (
    <ul className="space-y-1 text-xs">
      {items.map((a) => (
        <li key={a.url}>
          <a
            href={a.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 items-center gap-1 text-primary underline"
          >
            <ExternalLink className="size-3 shrink-0" />
            <bdi className="truncate">{a.site ? `${a.site}: ${a.title}` : a.title}</bdi>
          </a>
        </li>
      ))}
    </ul>
  );
}

function SearchRow({ search }: { search: TrendSearch }) {
  const c = useCopy();
  const { lang } = useI18n();
  const countries = search.countries.map((code) => countryName(code, lang));
  const comma = c("، ", ", ");
  return (
    <Row
      icon={<Search className="size-3" />}
      source={c("بحث Google", "Google searches")}
      title={search.query}
      facts={[
        searches(search.traffic, c),
        countries.slice(0, 2).join(comma) +
          (countries.length > 2 ? ` +${countries.length - 2}` : ""),
      ]}
    >
      {countries.length > 2 && <p>{countries.join(comma)}</p>}
      {!!search.also?.length && (
        <p>
          {c("عمليات بحث مشابهة: ", "Similar searches: ")}
          <bdi>{search.also.join(comma)}</bdi>
        </p>
      )}
      <Links items={search.news} />
    </Row>
  );
}

function TopicRow({ topic }: { topic: TrendTopic }) {
  const c = useCopy();
  const { lang } = useI18n();
  const change = formatChange(topic.news);
  const count = topic.news.article_count;
  return (
    <Row
      icon={<Newspaper className="size-3" />}
      source={
        topic.signals.includes("news_feeds")
          ? c("مواقع الأخبار", "News sites")
          : c("أخبار GDELT", "GDELT news")
      }
      title={lang === "ar" ? topic.title_ar : topic.title_en}
      facts={[
        count === null
          ? c(`في العيّنة: ${topic.sample_articles}`, `In the sample: ${topic.sample_articles}`)
          : c(`المقالات: ${count}`, `Articles: ${count}`),
        topic.news.sites ? c(`المواقع: ${topic.news.sites}`, `Sites: ${topic.news.sites}`) : "",
        change ? c(`التغيّر: \u2066${change}\u2069`, `Change: ${change}`) : "",
      ]}
    >
      <p dir="auto">{lang === "ar" ? topic.description_ar : topic.description_en}</p>
      <Links items={topic.articles.map((a) => ({ url: a.url, title: a.title, site: a.domain }))} />
    </Row>
  );
}

/** What the numbers cover, what is missing and their limits: closed until asked for. */
function About({
  snapshot,
  fmt,
}: {
  snapshot: TrendSnapshot;
  fmt: (iso?: string | null) => string;
}) {
  const c = useCopy();
  const { lang } = useI18n();
  const missing = snapshot.sources.flatMap((s) =>
    s.status === "failed"
      ? []
      : (s.missing ?? []).map((m) => (s.source === "google_trends" ? countryName(m, lang) : m)),
  );
  const fromGdelt = snapshot.sources.some((s) => s.source === "gdelt_doc");
  return (
    <details className="mt-6 text-sm leading-7 text-muted-foreground">
      <summary className="cursor-pointer">{c("عن هذه البيانات", "About this data")}</summary>
      <ul className="mt-2 list-disc ps-5">
        <li>
          {c("الفترة: ", "Period: ")}
          <bdi>{fmt(snapshot.range_start)}</bdi> – <bdi>{fmt(snapshot.range_end)}</bdi>
          {c(
            ` · عدد العناوين: ${snapshot.article_sample}`,
            ` · Headlines: ${snapshot.article_sample}`,
          )}
        </li>
        {missing.length > 0 && (
          <li>
            {c("تعذّرت قراءة: ", "Could not be read: ")}
            {missing.join(c("، ", ", "))}
          </li>
        )}
        <li>
          {c(
            "يجمع الذكاء الاصطناعي العناوين وعمليات البحث في مواضيع، وقد يخطئ أو يفوّت بعضها.",
            "AI groups the headlines and searches into topics, and can make mistakes or miss some.",
          )}
        </li>
        {fromGdelt ? (
          [...snapshot.gaps, ...snapshot.limitations].map((l) => (
            <li key={l} dir="ltr">
              {l}
            </li>
          ))
        ) : (
          <>
            <li>
              {c(
                "تأتي الأخبار من عدد قليل من المواقع، ولا تشمل وسائل التواصل الاجتماعي.",
                "The news comes from a small number of sites and does not include social media.",
              )}
            </li>
            <li>
              {c(
                "أرقام بحث Google تقريبية ولا تُقارن بأرقام الأخبار، لذا لا يعني ترتيب القائمة أن موضوعًا أهم من آخر.",
                "Google's search numbers are rough and can't be compared with the news numbers, so the order of the list does not rank one topic above another.",
              )}
            </li>
          </>
        )}
      </ul>
    </details>
  );
}

function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  );
}
