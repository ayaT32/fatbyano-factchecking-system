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
const { ImageChecks } = await import("@/components/image-checks");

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

// DECISIONS.md #56
describe("Community Forensics card", () => {
  afterEach(cleanup);

  it("shows the score as an estimate, without calling the image real or fake", () => {
    show(CHECK, "ar");
    const card = screen.getByRole("heading", { level: 3 }).closest("section")!;
    expect(card.textContent).toContain("كشف الصور المولّدة بالذكاء الاصطناعي (رأي ثانٍ)");
    expect(card.textContent).toContain("3%");
    expect(card.textContent).toContain("قد يخطئ");
    expect(card.textContent).toContain("للمراجعة");
  });

  it("says why there is no score", () => {
    show({ ...CHECK, status: "not_configured", score: null, error: "weights missing" }, "en");
    const card = screen.getByRole("heading", { level: 3 }).closest("section")!;
    expect(card.textContent).toContain("Not configured");
    expect(card.textContent).toContain("weights missing");
    expect(card.textContent).not.toContain("%");
  });
});
