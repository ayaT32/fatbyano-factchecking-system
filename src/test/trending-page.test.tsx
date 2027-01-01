import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/lib/i18n";
import {
  COUNTRY_CODES,
  SOURCE_COUNTRIES,
  countryName,
  matchCountry,
} from "@/lib/trending/countries";
import { savedFilters } from "@/lib/trending/filters";

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), snapshots: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/trending/server.functions", () => ({ refreshTrends: mocks.refresh }));
vi.mock("@/lib/trending/snapshots", () => ({
  useTrendSnapshot: (id: string | null) => ({ data: id ? mocks.snapshots[id] : undefined }),
}));
const { Route } = await import("@/routes/_authenticated/trending-topics");
const Page = Route.options.component!;

const snapshot = (id: string, status: string, title?: string) => ({
  id,
  status,
  window: "24h",
  range_start: "2026-12-28T00:00:00Z",
  range_end: "2026-12-29T00:00:00Z",
  collected_at: status === "running" ? null : "2026-12-29T00:00:00Z",
  timezone: "UTC",
  article_sample: 5,
  sources: [],
  gaps: [],
  limitations: [],
  error: status === "failed" ? "HTTP 429" : null,
  topics: title
    ? [
        {
          title_en: title,
          title_ar: title,
          description_en: "",
          description_ar: "",
          keywords: [],
          signals: [],
          countries: [],
          languages: [],
          articles: [],
          sample_articles: 2,
          first_seen: null,
          latest_seen: null,
          news: { article_count: 1, change: null, change_percent: null, error: null },
        },
      ]
    : [],
});

function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <Page />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

// DECISIONS.md #61
describe("trending topics page", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("meeno-lang", "en");
    mocks.snapshots = { old: snapshot("old", "completed", "Saved topic") };
    mocks.refresh.mockReset();
    mocks.refresh.mockResolvedValue({ snapshotId: "old", state: "cached", previousId: "old" });
  });
  afterEach(cleanup);

  it("shows the saved topics again with the same filters, without forcing a refresh", async () => {
    localStorage.setItem(
      "trending-topics-filters",
      JSON.stringify({
        source: "gdelt",
        win: "7d",
        country: "EG",
        language: "en",
        sort: "latest",
      }),
    );
    for (let visit = 0; visit < 2; visit++) {
      open();
      expect(await screen.findByText("Saved topic")).toBeTruthy();
      expect(mocks.refresh).toHaveBeenLastCalledWith({
        data: { source: "gdelt", window: "7d", country: "EG", language: "en", force: false },
      });
      cleanup();
    }
    expect(savedFilters()).toMatchObject({ win: "7d", country: "EG", sort: "latest" });
  });

  it.each([
    ["running", "Collecting new topics"],
    ["failed", "The refresh failed"],
  ])("keeps the saved topics when a refresh is %s", async (status, message) => {
    open();
    await screen.findByText("Saved topic");
    mocks.snapshots["new"] = snapshot("new", status);
    mocks.refresh.mockResolvedValue({ snapshotId: "new", state: "started", previousId: "old" });
    fireEvent.click(screen.getByRole("button", { name: "Refresh now" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain(message));
    expect(mocks.refresh.mock.lastCall![0].data.force).toBe(true);
    expect(screen.getByText("Saved topic")).toBeTruthy();
  });

  it("shows the new topics once they are ready", async () => {
    mocks.snapshots["new"] = snapshot("new", "completed", "New topic");
    mocks.refresh.mockResolvedValue({ snapshotId: "new", state: "started", previousId: "old" });
    open();
    expect(await screen.findByText("New topic")).toBeTruthy();
    expect(screen.queryByText("Saved topic")).toBeNull();
  });

  it("starts with news sites and Google searches, in one short list, all in Arabic", async () => {
    localStorage.setItem("meeno-lang", "ar");
    // GDELT choices the feeds do not have are kept, but not sent
    localStorage.setItem("trending-topics-filters", '{"win":"30d"}');
    const saved = snapshot("old", "partial", "موضوع");
    Object.assign(saved.topics[0]!, { signals: ["news_feeds"] });
    Object.assign(saved.topics[0]!.news, { sites: 3 });
    const sources = [
      { source: "news_feeds", status: "ok", error: null, missing: ["موقع"] },
      {
        source: "google_trends",
        status: "ok",
        error: null,
        missing: ["IQ"],
        items: [
          {
            query: "طقس",
            traffic: 2000,
            countries: ["EG", "SA"],
            started_at: null,
            also: ["الطقس غدا"],
            news: [],
          },
        ],
      },
    ];
    mocks.snapshots["old"] = { ...saved, sources, limitations: ["English text"] };
    open();
    await screen.findByText("موضوع");
    expect(mocks.refresh).toHaveBeenCalledWith({
      data: { source: "feeds", window: "24h", language: "ar", force: false },
    });
    expect(savedFilters().win).toBe("30d");
    expect(screen.queryByRole("heading", { name: "رائج في بحث Google" })).toBeNull();
    const rows = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(rows[0]).toContain("موضوعمواقع الأخبار · المقالات: 1 · المواقع: 3");
    expect(rows[1]).toContain("طقسبحث Google · أكثر من 2,000 بحث · مصر، السعودية");
    expect(rows[1]).toContain("عمليات بحث مشابهة: الطقس غدا");
    expect(document.body.textContent).toContain("تعذّرت قراءة: موقع، العراق");
    expect(document.body.textContent).not.toContain("English text");
  });

  it("finds a country by typing its name, in Arabic or English", async () => {
    localStorage.setItem("meeno-lang", "ar");
    localStorage.setItem("trending-topics-filters", '{"country":"SO"}');
    mocks.snapshots["old"] = snapshot("old", "completed", "موضوع");
    open();
    await screen.findByText("موضوع");
    // Google has no Somalia: not sent, but kept for GDELT
    expect(mocks.refresh.mock.calls[0]![0].data.country).toBeUndefined();
    expect(savedFilters().country).toBe("SO");
    fireEvent.click(screen.getByRole("combobox", { name: "بلد البحث في Google" }));
    expect(screen.getAllByRole("option").length).toBe(127);
    const box = screen.getByPlaceholderText("اكتب اسم البلد…");
    const found = () => screen.queryAllByRole("option").map((o) => o.textContent);
    fireEvent.change(box, { target: { value: "japan" } });
    await waitFor(() => expect(found()).toEqual(["اليابان"]));
    fireEvent.change(box, { target: { value: "الصومال" } });
    await screen.findByText("لا يوجد بلد بهذا الاسم في هذا المصدر.");
    fireEvent.change(box, { target: { value: "اسباني" } });
    await waitFor(() => expect(found()).toEqual(["إسبانيا"]));
    fireEvent.click(screen.getByRole("option"));
    await waitFor(() => expect(mocks.refresh.mock.lastCall![0].data.country).toBe("ES"));
    expect(savedFilters().country).toBe("ES");
  });

  it("shows news only for Sudan, and says why", async () => {
    localStorage.setItem("trending-topics-filters", '{"country":"SD"}');
    const sources = [{ source: "google_trends", status: "not_available", missing: [], items: [] }];
    mocks.snapshots["old"] = {
      ...snapshot("old", "completed", "Sudan topic"),
      country: "SD",
      sources,
    };
    open();
    await screen.findByText("Sudan topic");
    expect(mocks.refresh.mock.lastCall![0].data.country).toBe("SD");
    expect(document.body.textContent).toContain("no trending searches for this country (Sudan)");
  });

  it("names every country in both languages", () => {
    for (const code of COUNTRY_CODES)
      for (const lang of ["ar", "en"] as const) expect(countryName(code, lang)).not.toBe(code);
    expect(SOURCE_COUNTRIES.feeds.length).toBe(126);
    expect(matchCountry("SA", "سعودي")).toBe(1);
    expect(matchCountry("AE", "امارات")).toBe(1);
    expect(matchCountry("AE", "uae")).toBe(0);
  });

  it("ignores broken saved filters", () => {
    localStorage.setItem("trending-topics-filters", '{"win":"2h","country":"XX","from":"soon"}');
    expect(savedFilters()).toEqual({
      source: "feeds",
      win: "24h",
      country: "all",
      language: "ar",
      sort: "news_increase",
      from: "",
      to: "",
    });
  });
});
