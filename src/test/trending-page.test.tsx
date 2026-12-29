import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/lib/i18n";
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
      JSON.stringify({ win: "7d", country: "EG", language: "en", sort: "latest" }),
    );
    for (let visit = 0; visit < 2; visit++) {
      open();
      expect(await screen.findByText("Saved topic")).toBeTruthy();
      expect(mocks.refresh).toHaveBeenLastCalledWith({
        data: { window: "7d", country: "EG", language: "en", force: false },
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

  it("ignores broken saved filters", () => {
    localStorage.setItem("trending-topics-filters", '{"win":"2h","country":"XX","from":"soon"}');
    expect(savedFilters()).toEqual({
      win: "24h",
      country: "all",
      language: "ar",
      sort: "news_increase",
      from: "",
      to: "",
    });
  });
});
