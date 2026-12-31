import { describe, expect, it } from "vitest";
import { formatChange, onePerSource, sortTopics, type TrendTopic } from "@/lib/trending/types";

const topic = (
  title: string,
  count: number | null,
  change: number | null,
  latest: string,
): TrendTopic => ({
  title_en: title,
  title_ar: title,
  description_en: "",
  description_ar: "",
  keywords: [],
  signals: ["gdelt_doc"],
  countries: [],
  languages: [],
  articles: [],
  sample_articles: 2,
  first_seen: latest,
  latest_seen: latest,
  news: {
    article_count: count,
    previous_count: change === null ? null : (count ?? 0) - change,
    change,
    change_percent: null,
    timeline: [],
    error: null,
  },
});

describe("Trending topics (DECISIONS.md #46)", () => {
  const topics = [
    topic("A", 10, 2, "2026-12-22T01:00:00+00:00"),
    topic("B", 30, null, "2026-12-22T03:00:00+00:00"),
    topic("C", 5, 4, "2026-12-22T02:00:00+00:00"),
  ];

  it("sorts by one named signal, with missing values last", () => {
    expect(sortTopics(topics, "news_increase").map((t) => t.title_en)).toEqual(["C", "A", "B"]);
    expect(sortTopics(topics, "news_volume").map((t) => t.title_en)).toEqual(["B", "A", "C"]);
    expect(sortTopics(topics, "latest").map((t) => t.title_en)).toEqual(["B", "C", "A"]);
  });

  it("lists the sources in turn, up to 30 rows", () => {
    expect(onePerSource(["n1"], ["g1", "g2", "g3"])).toEqual(["n1", "g1", "g2", "g3"]);
    expect(onePerSource(Array(25).fill("n"), Array(25).fill("g")).length).toBe(30);
  });

  it("never invents a change GDELT did not give", () => {
    expect(formatChange(topics[1]!.news)).toBeNull();
    expect(formatChange({ ...topics[0]!.news, change_percent: 25 })).toBe("+2 (+25%)");
    expect(
      formatChange({ ...topics[0]!.news, change: -3, previous_count: 13, change_percent: -23.1 }),
    ).toBe("−3 (-23.1%)");
    expect(
      formatChange({ ...topics[0]!.news, previous_count: 0, change: 3, change_percent: null }),
    ).toBe("+3 (new)");
  });
});
