import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FactCheckReport } from "@/components/factcheck/fact-check-report";
import { platformOf, urlKey } from "@/lib/factcheck/report";
import { I18nProvider } from "@/lib/i18n";
import { liveStepText } from "@/lib/factcheck/names";
import { claimParts, geolocation } from "@/lib/factcheck/supabase-source";
import type { FactCheckRun } from "@/lib/factcheck/types";

afterEach(cleanup);

const RUN: FactCheckRun = {
  id: "aaaaaaaa-0000-0000-0000-000000000001",
  claim: { text: "الكركم يعالج السكري", sourceUrl: "https://x.com/someone/status/1" },
  mode: "auto",
  claimType: "health",
  highImpact: true,
  highImpactReason: "قد يدفع إلى ترك الدواء",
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
  analysis: { summary: "مراجعة منهجية لم تجد أثرًا. انظر https://www.cochrane.org/r/1" },
  verdictStep: { summary: "الادعاء **زائف**: لا دليل على البشر." },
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
      snippetOnly: false,
      seenOnly: false,
      addedBy: "agent",
    },
  ],
};

function renderReport(run: FactCheckRun) {
  localStorage.setItem("meeno-lang", "ar");
  return render(
    <I18nProvider>
      <FactCheckReport run={run} />
    </I18nProvider>,
  );
}

// The report page (DECISIONS.md #35)
describe("fact-check report", () => {
  it("lays out the sections in order and keeps the saved texts as they are", () => {
    renderReport(RUN);
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "01الادعاء",
      "02مصدر الادعاء",
      "03خلاصة الادعاء",
      "04نتيجة التحقق",
      "05التحقق",
      "06المصادر",
      "07الخلاصة",
    ]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("زائف، الكركم يعالج السكري");
    expect(screen.getByText("X")).toBeTruthy(); // the platform
    expect(screen.getByText(/قد يدفع إلى ترك الدواء/)).toBeTruthy();
    expect(screen.getByText("زائف", { selector: "strong" })).toBeTruthy(); // **bold** in the conclusion
  });

  it("links each sub-claim to its numbered source, and every link opens the original", () => {
    renderReport(RUN);
    const sources = document.getElementById("sources")!;
    const link = within(sources).getByRole("link", { name: "مراجعة كوكرين" });
    expect(link.getAttribute("href")).toBe("http://cochrane.org/r/1");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "[1]" }).getAttribute("href")).toBe("#source-1");
    // a bare URL in the analysis is clickable too
    expect(screen.getByRole("link", { name: "https://www.cochrane.org/r/1" })).toBeTruthy();
  });

  it("leaves out sections without data", () => {
    const { analysis: _a, verdictStep: _v, ...rest } = RUN;
    renderReport({ ...rest, claim: { text: "x" }, claimParts: [], sources: [], highImpact: false });
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(["01الادعاء", "02نتيجة التحقق"]);
    expect(screen.getByText("ملاحظة تحريرية")).toBeTruthy(); // the disclaimer is always there
  });
});

describe("report helpers", () => {
  it("matches URLs and names platforms", () => {
    expect(urlKey("https://www.Cochrane.org/r/1/")).toBe(urlKey("http://cochrane.org/r/1"));
    expect(platformOf("https://twitter.com/a/status/1")).toBe("X");
    expect(platformOf("https://www.bbc.com/arabic")).toBe("bbc.com");
    expect(platformOf("not a url")).toBeUndefined();
  });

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
