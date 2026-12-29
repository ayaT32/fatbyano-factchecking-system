/** Trending Topics snapshot types and pure helpers (DECISIONS.md #46; DEFAME DECISIONS.md #72). */

export const WINDOWS = ["24h", "7d", "30d", "custom"] as const;
export type TrendWindow = (typeof WINDOWS)[number];

/** Where the topics come from: news feeds with Google's daily trends (default), or GDELT (#62). */
export const TREND_SOURCES = ["feeds", "gdelt"] as const;
export type TrendSource = (typeof TREND_SOURCES)[number];

// The news outlets' country, as GDELT records it (not where the story happened)
export const COUNTRIES: Record<string, { ar: string; en: string }> = {
  EG: { ar: "مصر", en: "Egypt" },
  SA: { ar: "السعودية", en: "Saudi Arabia" },
  AE: { ar: "الإمارات", en: "United Arab Emirates" },
  SD: { ar: "السودان", en: "Sudan" },
  JO: { ar: "الأردن", en: "Jordan" },
  IQ: { ar: "العراق", en: "Iraq" },
  KW: { ar: "الكويت", en: "Kuwait" },
  QA: { ar: "قطر", en: "Qatar" },
  BH: { ar: "البحرين", en: "Bahrain" },
  OM: { ar: "عُمان", en: "Oman" },
  YE: { ar: "اليمن", en: "Yemen" },
  LB: { ar: "لبنان", en: "Lebanon" },
  SY: { ar: "سوريا", en: "Syria" },
  MA: { ar: "المغرب", en: "Morocco" },
  DZ: { ar: "الجزائر", en: "Algeria" },
  TN: { ar: "تونس", en: "Tunisia" },
  LY: { ar: "ليبيا", en: "Libya" },
  US: { ar: "الولايات المتحدة", en: "United States" },
  GB: { ar: "المملكة المتحدة", en: "United Kingdom" },
};
export const COUNTRY_CODES = Object.keys(COUNTRIES) as [string, ...string[]];
export const LANGUAGE_CODES = ["ar", "en"] as const;

export type SnapshotStatus = "running" | "completed" | "partial" | "failed";

export type TrendArticle = {
  url: string;
  title: string;
  domain: string;
  seen_at: string;
  source_country: string;
  language: string;
};

export type NewsSignal = {
  article_count: number | null;
  /** News feeds only: how many different sites */
  sites?: number;
  previous_count: number | null;
  change: number | null;
  change_percent: number | null;
  timeline: { time: string; count: number }[];
  first_observed?: string;
  latest_observed?: string;
  error: string | null;
};

export type TrendTopic = {
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  keywords: string[];
  signals: string[];
  countries: string[];
  languages: string[];
  articles: TrendArticle[];
  sample_articles: number;
  first_seen: string;
  latest_seen: string;
  news: NewsSignal;
};

/** One search from Google's daily trends; never merged with the news counts. */
export type TrendSearch = {
  query: string;
  traffic: number;
  countries: string[];
  started_at: string | null;
  news: { title: string; url: string; site: string }[];
};

export type SourceStatus = {
  source: string;
  label: string;
  status: "ok" | "failed" | "not_configured";
  error: string | null;
  note?: string;
  /** Sites or countries that could not be read */
  missing?: string[];
  items?: TrendSearch[];
};

export type TrendSnapshot = {
  id: string;
  window: TrendWindow;
  range_start: string;
  range_end: string;
  country: string | null;
  language: string | null;
  status: SnapshotStatus;
  topics: TrendTopic[];
  sources: SourceStatus[];
  limitations: string[];
  gaps: string[];
  error: string | null;
  article_sample: number;
  timezone: string;
  started_at: string;
  collected_at: string | null;
};

// Each sort names the one signal it uses; Google search interest is a separate signal, not shown yet
export const SORTS = ["news_increase", "news_volume", "latest"] as const;
export type TrendSort = (typeof SORTS)[number];

const missingLast = (v: number | null | undefined) =>
  v === null || v === undefined ? -Infinity : v;

export function sortTopics(topics: TrendTopic[], sort: TrendSort): TrendTopic[] {
  const copy = [...topics];
  if (sort === "news_increase")
    copy.sort((a, b) => missingLast(b.news.change) - missingLast(a.news.change));
  else if (sort === "news_volume")
    copy.sort((a, b) => missingLast(b.news.article_count) - missingLast(a.news.article_count));
  else copy.sort((a, b) => b.latest_seen.localeCompare(a.latest_seen));
  return copy;
}

/** "+6 (+150%)", "−2", "+3 (new)" or null when GDELT gave no previous count: never invented. */
export function formatChange(news: NewsSignal): string | null {
  if (news.change === null || news.previous_count === null) return null;
  const sign = news.change > 0 ? "+" : news.change < 0 ? "−" : "±";
  const amount = `${sign}${Math.abs(news.change)}`;
  if (news.change_percent !== null)
    return `${amount} (${news.change > 0 ? "+" : ""}${news.change_percent}%)`;
  return news.previous_count === 0 && news.change > 0 ? `${amount} (new)` : amount;
}

export function isRunning(snapshot: TrendSnapshot | null | undefined): boolean {
  return snapshot?.status === "running";
}
