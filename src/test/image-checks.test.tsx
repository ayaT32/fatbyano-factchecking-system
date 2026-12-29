import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/lib/i18n";
import type { ImageCheck } from "@/lib/factcheck/image-checks";

const state = vi.hoisted(() => ({ checks: [] as unknown[] }));
vi.mock("@/lib/factcheck/image-checks", () => ({
  useImageChecks: () => ({ data: state.checks, refetch: vi.fn() }),
  saveOcrText: vi.fn(),
}));
vi.mock("@/lib/factcheck/server.functions", () => ({
  refreshImageChecks: vi.fn(),
  runImageChecks: vi.fn(),
}));
vi.mock("@/lib/factcheck.functions", () => ({ lookupAddress: vi.fn() }));
const { ImageChecks } = await import("@/components/image-checks");
const { ImageLocationCard } = await import("@/components/factcheck/image-location");

const CHECK: ImageCheck = {
  id: "1",
  check: "community_forensics",
  provider: "community_forensics",
  status: "completed",
  label: null,
  score: 0.0312,
  details: {},
  error: null,
  editedText: null,
  editedAt: null,
  updatedAt: "",
};

function show(check: ImageCheck, lang: string) {
  localStorage.setItem("meeno-lang", lang);
  state.checks = [check];
  return render(
    <I18nProvider>
      <ImageChecks claimId="c" />
    </I18nProvider>,
  );
}

const card = () => screen.getByRole("heading", { level: 3 }).closest("section")!.textContent!;
const TOOLS = /TruFor|Reality Defender|Community Forensics|Google/;

// DECISIONS.md #59
describe("image check cards", () => {
  afterEach(cleanup);

  it("says in words what a low score means, without calling the image real", () => {
    show(CHECK, "ar");
    expect(card()).toContain("كشف الذكاء الاصطناعي – الفحص الثاني");
    expect(card()).toContain("علامات قليلة على الذكاء الاصطناعي (3%)");
    expect(card()).toContain("وليست مقدار الجزء المصنوع بالذكاء الاصطناعي");
    expect(card()).toContain("لا تثبت أن الصورة حقيقية");
  });

  it.each([
    [0.29, "Few signs of AI (29%)"],
    [0.3, "Unclear result (30%)"],
    [0.7, "Unclear result (70%)"],
    [0.71, "Strong signs of AI (71%)"],
  ])("puts a score of %s in words", (score, text) => {
    show({ ...CHECK, score }, "en");
    expect(card()).toContain(text);
  });

  it("talks about editing, not AI, for the edited areas", () => {
    show({ ...CHECK, check: "trufor", provider: "trufor", score: 0.9 }, "en");
    expect(card()).toContain("Edited areas in the photo");
    expect(card()).toContain("Strong signs of editing (90%)");
  });

  it("is all in Arabic, or all in English, and hides the tools' names", () => {
    const error = "Reality Defender: TruFor weights missing";
    const checks: ImageCheck[] = [
      { ...CHECK, check: "ai_detection", provider: "reality_defender", label: "AUTHENTIC" },
      { ...CHECK, check: "ai_detection", provider: "reality_defender", label: "NEW LABEL" },
      { ...CHECK, check: "trufor", provider: "trufor" },
      { ...CHECK, check: "ocr", provider: "google_vision", status: "no_result", score: null },
      ...(["failed", "unsupported", "not_configured", "pending"] as const).map((status) => ({
        ...CHECK,
        status,
        score: null,
        error,
      })),
    ];
    for (const check of checks) {
      show(check, "ar");
      expect(card()).not.toMatch(/[A-Za-z]/);
      cleanup();
      show(check, "en");
      expect(card()).not.toMatch(/[\u0600-\u06FF]/);
      expect(card()).not.toMatch(TOOLS);
      cleanup();
    }
  });
});

// DECISIONS.md #60
it("puts the image's location in the same box, with its status", () => {
  localStorage.setItem("meeno-lang", "en");
  const place = { name: "Libya", nameAr: "ليبيا", share: 0.55 };
  for (const [precision, badge] of [
    ["approximate", "For review"],
    ["inconclusive", "Inconclusive"],
    ["unavailable", "Failed"],
  ] as const) {
    render(
      <I18nProvider>
        <ImageLocationCard
          result={{ precision, topLocations: ["Libya"], places: [place], areas: [] }}
        />
      </I18nProvider>,
    );
    const box = screen.getByRole("heading", { level: 4 }).closest("section")!;
    expect(box.className).toContain("border");
    expect(box.querySelector("header")!.textContent).toContain(badge);
    expect(box.textContent).toContain("Search for an address on the map");
    cleanup();
  }
});
