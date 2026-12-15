import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReviewPanel } from "@/components/factcheck/review-panel";
import { I18nProvider } from "@/lib/i18n";
import { liveStepText } from "@/lib/factcheck/names";
import { claimParts, geolocation } from "@/lib/factcheck/supabase-source";
import type { FactCheckRun } from "@/lib/factcheck/types";

afterEach(cleanup);

// jsdom has no ResizeObserver; the panel only uses it to place comment cards
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const RUN: FactCheckRun = {
  id: "aaaaaaaa-0000-0000-0000-000000000001",
  claim: { text: "الكركم يعالج السكري" },
  mode: "auto",
  claimType: "health",
  highImpact: false,
  claimParts: [
    {
      part: "الكركم يعالج السكري من النوع الثاني",
      core: true,
      finding: "refuted",
      urls: ["https://www.cochrane.org/r/1/"],
    },
    { part: "دراسة 2020 أثبتت ذلك", core: false, finding: "unverified", urls: [] },
  ],
  status: "done",
  createdAt: "2026-12-15T10:00:00Z",
  finishedAt: "2026-12-15T10:05:00Z",
  plan: { summary: "البحث عن مراجعات منهجية." },
  analysis: { summary: "مراجعة منهجية لم تجد أثرًا." },
  verdictStep: { summary: "الادعاء زائف: لا دليل على البشر." },
  decisions: [],
  agentVerdict: "false",
  reviewerVerdict: "false",
  finalVerdict: "false",
  settledBy: "agreement",
  reviewerEnabled: true,
  needsHumanReview: false,
  sources: [
    {
      url: "http://cochrane.org/r/1",
      title: "مراجعة كوكرين",
      publisher: "Cochrane",
      publishedOn: "2024-01-02",
      credibility: 0.95,
      stance: "refutes",
      passage: "لم تجد 12 تجربة بشرية أثرًا على HbA1c.",
      claimPart: "الكركم يعالج السكري من النوع الثاني",
      partFinding: "refuted",
      snippetOnly: false,
      seenOnly: false,
      addedBy: "agent",
    },
  ],
};

function renderPanel(run: FactCheckRun) {
  localStorage.setItem("meeno-lang", "ar");
  return render(
    <I18nProvider>
      <ReviewPanel run={run} onClose={() => {}} />
    </I18nProvider>,
  );
}

// The Review panel is the on-screen report again, organized (DECISIONS.md #40)
describe("review panel report", () => {
  it("orders the sections: claim, verdict, claim parts, plan, evidence, analysis", () => {
    renderPanel(RUN);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "الادعاء",
      "الحكم",
      "أجزاء الادعاء",
      "الخطة",
      "الأدلة التي جُمعت (1)",
      "التحليل",
    ]);
  });

  it("shows each collected source in full: link, publisher, date, finding and passage", () => {
    renderPanel(RUN);
    const evidence = screen.getByText("الأدلة التي جُمعت (1)").closest("section")!;
    const link = within(evidence).getByRole("link", { name: /مراجعة كوكرين/ });
    expect(link.getAttribute("href")).toBe("http://cochrane.org/r/1");
    expect(within(evidence).getByText("Cochrane")).toBeTruthy();
    expect(within(evidence).getByText("2024-01-02")).toBeTruthy();
    expect(within(evidence).getByText("لم تجد 12 تجربة بشرية أثرًا على HbA1c.")).toBeTruthy();
  });

  it("hides sections without data", () => {
    const { analysis: _a, plan: _p, ...rest } = RUN;
    renderPanel({ ...rest, claimParts: [], sources: [] });
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["الادعاء", "الحكم"]);
  });
});

describe("report helpers", () => {
  it("reads the saved parts and geolocation defensively", () => {
    expect(
      claimParts([
        { part: "a", core: true, finding: "refuted", urls: ["u"] },
        { part: "b", finding: "odd" },
        null,
      ]),
    ).toEqual([{ part: "a", core: true, finding: "refuted", urls: ["u"] }]);
    expect(claimParts(null)).toEqual([]);
    expect(
      geolocation({
        precision: "approximate",
        most_likely_location: "Egypt",
        top_locations: ["Egypt"],
      }),
    ).toEqual({
      precision: "approximate",
      mostLikelyLocation: "Egypt",
      topLocations: ["Egypt"],
    });
    expect(geolocation({ precision: "certain" })).toBeUndefined();
  });

  it("names the live step, with its detail", () => {
    expect(liveStepText({ kind: "searching", detail: "turmeric diabetes" }, "en")).toBe(
      "Searching: turmeric diabetes",
    );
    expect(liveStepText({ kind: "judging" }, "ar")).toBe("يزن الأدلة لكل جزء من الادعاء");
    expect(liveStepText({ kind: "new_kind" }, "en")).toBe("Working");
  });
});
