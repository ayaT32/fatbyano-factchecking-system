/** Remembers the Trending Topics filters in this browser, so leaving the page and coming back shows
 * the same saved topics (DECISIONS.md #61). The topics themselves are in Supabase. */
import { z } from "zod";
import { COUNTRY_CODES } from "./countries";
import { LANGUAGE_CODES, TREND_SOURCES, WINDOWS } from "./types";

export const ALL = "all";
const KEY = "trending-topics-filters";
const day = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/);

const schema = z.object({
  source: z.enum(TREND_SOURCES).catch("feeds"),
  win: z.enum(WINDOWS).catch("24h"),
  country: z.enum([ALL, ...COUNTRY_CODES]).catch(ALL),
  language: z.enum([ALL, ...LANGUAGE_CODES]).catch("ar"),
  sort: z.enum(["news_increase", "news_volume", "latest"]).catch("news_increase"),
  from: day.catch(""),
  to: day.catch(""),
});
export type TrendFilters = z.infer<typeof schema>;

export function savedFilters(): TrendFilters {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {});
  } catch {
    return schema.parse({}); // no storage (server, private mode) or a broken value
  }
}

export function saveFilters(filters: TrendFilters) {
  try {
    localStorage.setItem(KEY, JSON.stringify(filters));
  } catch {
    // without storage the filters just reset
  }
}
