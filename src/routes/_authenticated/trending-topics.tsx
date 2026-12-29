/**
 * Trending Topics dashboard (DECISIONS.md #46; DEFAME DECISIONS.md #72): topics getting more
 * attention over the past day in news sites' feeds and Google searches (the default, #62), or in
 * GDELT's monitored online news over a past day, week, month or custom range.
 * It measures attention only: no claim is classified, nothing is judged true or false, and
 * popularity is never shown as evidence. Each signal is shown on its own, never merged.
 */
import { CountrySelect } from "@/components/country-select";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, Newspaper, RefreshCw, Search } from "lucide-react";
import { PageHeader, StatCard } from "@/components/page-header";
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

      <p className="mb-6 border-s-2 border-primary bg-primary-soft/40 p-4 text-sm leading-7 text-accent-foreground">
        {c(
          "تعرض هذه الصفحة المواضيع التي ازداد الاهتمام بها فقط. لا تصنّف الادعاءات ولا تحكم على صحة أي شيء، والانتشار ليس دليلًا.",
          "This page shows only which topics are getting more attention. It does not classify claims or decide whether anything is true, and popularity is not evidence.",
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
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              accent
              label={c("المواضيع", "Topics")}
              value={running ? "…" : topics.length}
            />
            <StatCard
              label={c("آخر تحديث", "Last refresh")}
              value={running ? c("جارٍ الجمع…", "Collecting…") : fmt(snapshot.collected_at)}
              {...(snapshot.collected_at
                ? { hint: `${snapshot.collected_at} (${snapshot.timezone})` }
                : {})}
            />
            <StatCard
              label={c("عيّنة المقالات", "Article sample")}
              value={running ? "…" : snapshot.article_sample}
              hint={`${fmt(snapshot.range_start)} – ${fmt(snapshot.range_end)}`}
            />
          </div>

          <SourceList snapshot={snapshot} />

          {running ? (
            <div
              role="status"
              className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"
            >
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
              className="mt-8 flex items-start gap-2 rounded-md border border-destructive/40 p-4 text-sm text-destructive"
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
          ) : feeds ? (
            <FeedsResult snapshot={snapshot} topics={topics} fmt={fmt} />
          ) : topics.length === 0 ? (
            <DataState
              empty={c(
                "لم تُجمَع مواضيع لهذه الفلاتر والفترة.",
                "No topics were collected for these filters and dates.",
              )}
            />
          ) : (
            <ol className="mt-8 divide-y border-y">
              {topics.map((topic, i) => (
                <TopicCard
                  key={`${topic.title_en}-${i}`}
                  topic={topic}
                  rank={i + 1}
                  windowName={windowLabel[snapshot.window]}
                  fmt={fmt}
                />
              ))}
            </ol>
          )}

          {!running && !feeds && (
            <section className="mt-8 space-y-4 text-sm leading-7">
              {snapshot.gaps.length > 0 && (
                <div>
                  <h2 className="font-semibold">{c("بيانات ناقصة", "Data gaps")}</h2>
                  <ul className="list-disc ps-5 text-muted-foreground" dir="ltr">
                    {snapshot.gaps.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h2 className="font-semibold">{c("حدود هذه البيانات", "Limitations")}</h2>
                <ul className="list-disc ps-5 text-muted-foreground" dir="ltr">
                  {snapshot.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const searches = (n: number, c: (ar: string, en: string) => string) =>
  n ? c(`أكثر من ${n.toLocaleString("en")} بحث`, `${n.toLocaleString("en")}+ searches`) : "";

/** News topics and Google searches side by side: two separate signals, never merged (#62). */
function FeedsResult({
  snapshot,
  topics,
  fmt,
}: {
  snapshot: TrendSnapshot;
  topics: TrendTopic[];
  fmt: (iso?: string | null) => string;
}) {
  const c = useCopy();
  const { lang } = useI18n();
  const news = snapshot.sources.find((s) => s.source === "news_feeds");
  const google = snapshot.sources.find((s) => s.source === "google_trends");
  const country = (code: string) => countryName(code, lang);
  const missing = [
    ...(news?.missing ?? []),
    ...(google?.status === "failed" ? [] : (google?.missing ?? [])).map(country),
  ];
  return (
    <>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="news-topics">
          <h2 id="news-topics" className="text-lg font-semibold">
            {c("رائج في مواقع الأخبار", "Trending on news sites")}
          </h2>
          {topics.length > 0 ? (
            <ol className="mt-3 divide-y border-y">
              {topics.map((topic, i) => (
                <TopicCard
                  key={`${topic.title_en}-${i}`}
                  topic={topic}
                  rank={i + 1}
                  windowName={c("آخر 24 ساعة", "Past 24 hours")}
                  fmt={fmt}
                />
              ))}
            </ol>
          ) : (
            <DataState
              empty={
                news?.status === "failed"
                  ? c("تعذّر جمع مواضيع الأخبار.", "News topics could not be collected.")
                  : c(
                      "لا توجد مواضيع مشتركة بين العناوين.",
                      "No topics were shared by the headlines.",
                    )
              }
            />
          )}
        </section>
        <section aria-labelledby="google-searches">
          <h2 id="google-searches" className="text-lg font-semibold">
            {c("رائج في بحث Google", "Trending in Google searches")}
          </h2>
          {google?.items?.length ? (
            <ol className="mt-3 divide-y rounded-xl border border-border bg-card px-4">
              {google.items.map((s) => (
                <SearchRow key={s.query} search={s} country={country} />
              ))}
            </ol>
          ) : (
            <DataState
              empty={c(
                "تعذّرت قراءة بحث Google الآن. حاول مرة أخرى بعد نصف ساعة.",
                "Google searches could not be read for now. Try again in half an hour.",
              )}
            />
          )}
        </section>
      </div>
      <section className="mt-8 text-sm leading-7 text-muted-foreground">
        {missing.length > 0 && (
          <p>
            {c("تعذّرت قراءة: ", "Could not be read: ")}
            {missing.join(c("، ", ", "))}
          </p>
        )}
        <h2 className="font-semibold text-foreground">{c("حدود هذه البيانات", "Limitations")}</h2>
        <ul className="list-disc ps-5">
          <li>
            {c(
              "تأتي مواضيع الأخبار من عدد قليل من المواقع، ولا تشمل وسائل التواصل الاجتماعي.",
              "News topics come from a small number of sites and do not include social media.",
            )}
          </li>
          <li>
            {c(
              "يجمع الذكاء الاصطناعي العناوين في مواضيع، وقد يخطئ أو يفوّت بعضها.",
              "AI groups the headlines into topics, and can make mistakes or miss some.",
            )}
          </li>
          <li>
            {c(
              "أرقام بحث Google تقريبية ولكل بلد على حدة، ولا تُدمج مع أرقام الأخبار.",
              "Google's search numbers are rough and per country, and are not merged with the news numbers.",
            )}
          </li>
        </ul>
      </section>
    </>
  );
}

function SearchRow({
  search,
  country,
}: {
  search: TrendSearch;
  country: (code: string) => string;
}) {
  const c = useCopy();
  return (
    <li className="space-y-1 py-3">
      <p className="text-sm font-semibold" dir="auto">
        {search.query}
      </p>
      <p className="text-xs text-muted-foreground">
        {[searches(search.traffic, c), search.countries.map(country).join(c("، ", ", "))]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {search.news.map((n) => (
        <a
          key={n.url}
          href={n.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-w-0 items-center gap-1 text-xs text-primary underline"
          dir="auto"
        >
          <ExternalLink className="size-3 shrink-0" />
          <span className="truncate">{n.site ? `${n.site}: ${n.title}` : n.title}</span>
        </a>
      ))}
    </li>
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

function SourceList({
  snapshot,
}: {
  snapshot: {
    sources: {
      source: string;
      label: string;
      status: string;
      error: string | null;
      note?: string;
    }[];
  };
}) {
  const c = useCopy();
  const statusText: Record<string, string> = {
    ok: c("يعمل", "OK"),
    failed: c("متعطّل", "Unavailable"),
    not_configured: c("غير متصل", "Not connected"),
  };
  return (
    <ul className="mt-6 flex flex-wrap gap-2 text-xs" aria-label={c("الإشارات", "Signals")}>
      {snapshot.sources.map((s) => (
        <li
          key={s.source}
          title={s.source === "gdelt_doc" ? (s.error ?? undefined) : undefined}
          className={`rounded-full border px-3 py-1 ${s.status === "failed" ? "border-destructive/50 text-destructive" : "text-muted-foreground"}`}
        >
          {s.source === "gdelt_doc"
            ? c("التغطية الإخبارية المرصودة (GDELT)", "Monitored news coverage (GDELT)")
            : s.source === "news_feeds"
              ? c("مواقع الأخبار", "News sites")
              : c("بحث Google", "Google searches")}
          {" · "}
          {statusText[s.status] ?? s.status}
        </li>
      ))}
    </ul>
  );
}

function TopicCard({
  topic,
  rank,
  windowName,
  fmt,
}: {
  topic: TrendTopic;
  rank: number;
  windowName: string;
  fmt: (iso?: string | null) => string;
}) {
  const c = useCopy();
  const { lang } = useI18n();
  const change = formatChange(topic.news);
  const fromFeeds = topic.signals.includes("news_feeds");
  return (
    <li className="grid gap-4 py-6 md:grid-cols-[3rem_1fr]">
      <span className="font-sans text-2xl font-bold tabular-nums text-gold-ink">
        {String(rank).padStart(2, "0")}
      </span>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-medium text-accent-foreground">
            <Newspaper className="size-3" />
            {fromFeeds
              ? c("رائج في مواقع الأخبار", "Trending on news sites")
              : c("رائج في التغطية الإخبارية المرصودة", "Trending in monitored news coverage")}
          </span>
          <span>{windowName}</span>
          {topic.countries.length > 0 && (
            <>
              <span>·</span>
              <span>{topic.countries.join("، ")}</span>
            </>
          )}
          {!fromFeeds && topic.languages.length > 0 && (
            <>
              <span>·</span>
              <span>{topic.languages.join(", ")}</span>
            </>
          )}
        </div>
        <h2 className="text-base font-semibold leading-8" dir="auto">
          {lang === "ar" ? topic.title_ar : topic.title_en}
        </h2>
        <p className="text-sm leading-7 text-muted-foreground" dir="auto">
          {lang === "ar" ? topic.description_ar : topic.description_en}
        </p>
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <Fact
            label={c("مقالات مطابقة في الفترة", "Matching articles in window")}
            value={topic.news.article_count ?? c("غير متاح", "Not available")}
          />
          {fromFeeds ? (
            <Fact label={c("عدد المواقع", "Different sites")} value={topic.news.sites ?? "—"} />
          ) : (
            <>
              <Fact
                label={c("التغيّر عن الفترة السابقة", "Change vs. previous period")}
                value={change ?? c("غير متاح", "Not available")}
              />
              <Fact
                label={c("في عيّنة العناوين", "In the headline sample")}
                value={topic.sample_articles}
              />
              <Fact
                label={c("كلمات البحث", "Search keywords")}
                value={<span dir="auto">{topic.keywords.join("، ")}</span>}
              />
            </>
          )}
          <Fact
            label={c("أول ظهور", "First observed")}
            value={fmt(topic.news.first_observed ?? topic.first_seen)}
          />
          <Fact
            label={c("آخر ظهور", "Latest observed")}
            value={fmt(topic.news.latest_observed ?? topic.latest_seen)}
          />
        </dl>
        {topic.news.error && (
          <p className="flex items-start gap-1 text-xs text-destructive" dir="ltr">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" />
            {topic.news.error}
          </p>
        )}
        <ul className="space-y-1 pt-1 text-xs">
          {topic.articles.map((a) => (
            <li key={a.url} className="flex flex-wrap items-center gap-x-2">
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 text-primary underline"
                dir="auto"
              >
                <ExternalLink className="size-3 shrink-0" />
                <span className="truncate">{a.title || a.domain}</span>
              </a>
              <span className="text-muted-foreground">
                {a.domain} · {fmt(a.seen_at)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-dashed py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
