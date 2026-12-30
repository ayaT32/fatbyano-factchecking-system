import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReviewPanel } from "@/components/factcheck/review-panel";
import { RichText } from "@/components/factcheck/rich-text";
import { SourceRow } from "@/components/factcheck/run-cards";
import { quoteLink } from "@/lib/factcheck/names";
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
  researchOnly: false,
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
  it("is a formal report: title block, then numbered sections from the executive summary on", () => {
    renderPanel(RUN);
    expect(screen.getByRole("heading", { level: 2, name: "تقرير التحقق" })).toBeTruthy();
    expect(screen.getByText("aaaaaaaa")).toBeTruthy(); // the report ID
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "1. الملخص التنفيذي",
      "2. الادعاء",
      "3. الحكم والتبرير",
      "4. أجزاء الادعاء",
      "5. الخطة",
      "6. الأدلة التي جُمعت (1)",
      "7. التحليل",
    ]);
    const summary = screen.getByText("1. الملخص التنفيذي").closest("section")!;
    expect(within(summary).getByText("أبرز النتائج:")).toBeTruthy();
  });

  it("shows each collected source in full: link, publisher, date, finding and passage", () => {
    renderPanel(RUN);
    const evidence = screen.getByText("6. الأدلة التي جُمعت (1)").closest("section")!;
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
    expect(titles).toEqual(["1. الملخص التنفيذي", "2. الادعاء", "3. الحكم والتبرير"]);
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
      places: [],
      areas: [],
    });
    expect(geolocation({ precision: "certain" })).toBeUndefined();
  });

  it("always shows the geolocation, as an estimate", () => {
    const result = geolocation({
      precision: "inconclusive",
      top_locations: ["Libya", "Syria"],
      places: [
        { name: "Libya", name_ar: "ليبيا", share: 0.46 },
        { name: "Syria", name_ar: "سوريا", share: 0.02 },
      ],
      areas: [
        { lat: 32.7, lon: 36.6, name: "Old Gate" },
        { lat: 32.709, lon: 36.5662 },
        {
          lat: 30.04,
          lon: 31.23,
          name: "Tahrir Square, Cairo",
          tools: ["clues", "geoclip"],
          clue_ar: "لافتة",
          place_id: "abc",
        },
        { lat: 33.5, lon: 36.3, tools: [], gps: true },
        { lat: "x" },
      ],
    })!;
    renderPanel({ ...RUN, geolocation: result });
    expect(screen.getByText(/غير حاسم/)).toBeTruthy();
    expect(screen.getByText(/سوريا/).textContent).toContain("2%");
    expect(screen.getByText("Old Gate").closest("li")!.textContent).toContain("معلم محتمل");
    expect(screen.getByText("32.709, 36.5662")).toBeTruthy();
    const satellite = screen.getAllByRole("link", { name: "قمر صناعي" });
    expect(satellite).toHaveLength(4);
    expect(screen.getByText("33.5, 36.3").closest("li")!.textContent).toContain("بيانات GPS");
    const agreed = screen.getByText("Tahrir Square, Cairo").closest("li")!;
    expect(agreed.textContent).toContain(
      "اقترحته 2 من 4 أدوات: تفاصيل في الصورة، GeoCLIP، موجود على خرائط Google. لافتة",
    );
    expect(agreed.querySelector("a")!.getAttribute("href")).toContain(
      "query=Tahrir%20Square%2C%20Cairo&query_place_id=abc",
    );
    expect(satellite[1]!.getAttribute("href")).toContain("center=32.709,36.5662&zoom=16");
    expect(screen.getByText(/ليس دليلًا على مكان التقاطها/)).toBeTruthy();
    cleanup();
    renderPanel({ ...RUN, geolocation: geolocation({ precision: "unavailable" })! });
    expect(screen.getByText("تعذر تقدير موقع الصورة")).toBeTruthy();
  });

  it("names the live step, with its detail", () => {
    expect(liveStepText({ kind: "searching", detail: "turmeric diabetes" }, "en")).toBe(
      "Searching: turmeric diabetes",
    );
    expect(liveStepText({ kind: "judging" }, "ar")).toBe("يزن الأدلة لكل جزء من الادعاء");
    expect(liveStepText({ kind: "new_kind" }, "en")).toBe("Working");
  });
});

// Step texts as formatted text with numbered citations (DECISIONS.md #42)
describe("rich text", () => {
  const VERDICT =
    "كذلك فإن التعرض غير المحمي للشمس ليس علاجًا مثبتًا ([NIH](https://pmc.ncbi.nlm.nih.gov/articles/PMC2432048/)، [Mayo Clinic](https://www.mayoclinic.org/ar/x)). لذا فالادعاء **مضلل**.\n\n" +
    "| Part | Core? | Finding | Key evidence |\n| --- | --- | --- | --- |\n| الخليط يعالج البهاق | yes | refuted | https://pmc.ncbi.nlm.nih.gov/articles/PMC2432048 |\n\n" +
    "**High impact: yes - قد يسبب حروقًا.** القرار: `misleading`";
  const SOURCES = [
    { ...RUN.sources[0]!, url: "https://www.mayoclinic.org/ar/x" },
    { ...RUN.sources[0]!, url: "http://pmc.ncbi.nlm.nih.gov/articles/PMC2432048" },
  ];

  function renderText() {
    localStorage.setItem("meeno-lang", "ar");
    return render(
      <I18nProvider>
        <RichText text={VERDICT} sources={SOURCES} />
      </I18nProvider>,
    );
  }

  it("cites sources by their number in the Sources list, never as raw addresses", () => {
    const { container } = renderText();
    expect(container.textContent).not.toContain("https://");
    expect(container.textContent).not.toContain("Mayo Clinic");
    const two = screen.getAllByRole("link", { name: "NIH" })[0]!;
    expect(two.textContent).toBe("[2]");
    expect(two.getAttribute("href")).toBe("https://pmc.ncbi.nlm.nih.gov/articles/PMC2432048/");
    expect(screen.getByRole("link", { name: "Mayo Clinic" }).textContent).toBe("[1]");
  });

  it("shows bold, tables and DEFAME's English words in Arabic", () => {
    const { container } = renderText();
    // the **bold** word and the `misleading` code both read «مضلل»
    expect(screen.getAllByText("مضلل", { selector: "p > strong" })).toHaveLength(2);
    const headers = [...container.querySelectorAll("th")].map((th) => th.textContent);
    expect(headers).toEqual(["الجزء", "أساسي؟", "النتيجة", "الأدلة الرئيسية"]);
    expect(container.textContent).toContain("أثر مرتفع: نعم");
    expect(container.textContent).toContain("القرار: مضلل");
    expect(container.textContent).not.toContain("`");
  });
});

describe("plan layout", () => {
  const PLAN =
    "تفكيك الادعاء:\n- **الأساسي:** الخليط يعالج البهاق.\n- الجرعة: مرتان يوميًا.\n" +
    "- search(query='البهاق علاج', platform='google', mode='search', limit=10)\n" +
    "- search(image='<image:9>', platform='google', mode='search', limit=10)\n\n# الترجمة";

  it("shows lists, readable search steps and drops the echoed heading", () => {
    localStorage.setItem("meeno-lang", "ar");
    const { container } = render(
      <I18nProvider>
        <RichText text={PLAN} />
      </I18nProvider>,
    );
    const steps = [...container.querySelectorAll("li[title]")].map((li) => li.textContent);
    expect(steps).toEqual(["بحث (Google): «البهاق علاج»", "بحث عكسي عن الصورة (Google)"]);
    expect(container.querySelectorAll("ul.list-disc li")).toHaveLength(2);
    expect(container.textContent).not.toContain("search(");
    expect(container.textContent).not.toContain("الترجمة");
  });
});

// Health framework (DECISIONS.md #45)
describe("health framework", () => {
  it("links to the exact quote on the page, as DEFAME does", () => {
    expect(quoteLink("https://a.org/p#top", "black seed oil")).toBe(
      "https://a.org/p#:~:text=black%20seed%20oil",
    );
    expect(
      quoteLink(
        "https://a.org/p",
        "one two three four five six seven eight nine ten-eleven twelve",
      ),
    ).toBe(
      "https://a.org/p#:~:text=one%20two%20three%20four%20five,eight%20nine%20ten%2Deleven%20twelve",
    );
  });

  it("shows a source's quote with a link that opens the page at it, instead of the summary", () => {
    localStorage.setItem("meeno-lang", "ar");
    const quoted = { ...RUN.sources[0]!, quote: "Nigella sativa did not improve vitiligo." };
    render(
      <I18nProvider>
        <ul>
          <SourceRow source={quoted} n={1} />
        </ul>
      </I18nProvider>,
    );
    expect(screen.getByText("«Nigella sativa did not improve vitiligo.»")).toBeTruthy();
    const link = screen.getByRole("link", { name: /افتح الصفحة عند هذا المقطع/ });
    expect(link.getAttribute("href")).toContain(
      "#:~:text=Nigella%20sativa%20did%20not%20improve%20vitiligo.",
    );
    expect(screen.queryByText("المقطع ذو الصلة")).toBeNull();
  });
});
