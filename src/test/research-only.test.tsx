import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ResearchCard } from "@/components/factcheck/research-card";
import { Composer } from "@/components/factcheck/composer";
import { VerdictBadge } from "@/components/verdict-badge";
import { offersChoice, type FactCheckRun, type Label } from "@/lib/factcheck/types";
import { I18nProvider } from "@/lib/i18n";

afterEach(cleanup);

// Research only: a check without an AI verdict (DECISIONS.md #49)
const RUN: FactCheckRun = {
  id: "r1",
  claim: { text: "a claim" },
  mode: "auto",
  claimType: "general",
  highImpact: false,
  claimParts: [],
  status: "done",
  createdAt: "2026-12-21T00:00:00Z",
  analysis: { summary: "- According to A, X happened." },
  decisions: [],
  reviewerEnabled: false,
  researchOnly: true,
  needsHumanReview: false,
  sources: [
    { url: "https://a.org/1", title: "A", snippetOnly: false, seenOnly: false, addedBy: "agent" },
  ],
};
const button = (name: RegExp) => screen.getByRole("button", { name });
function show(run = RUN, onVerdict = vi.fn(async (_label: Label, _reason: string) => {})) {
  render(
    <I18nProvider>
      <ResearchCard run={run} onOpenReview={() => {}} onVerdict={onVerdict} />
    </I18nProvider>,
  );
  return onVerdict;
}

it("shows the summary and the sources, and no verdict", () => {
  show();
  expect(screen.getByText(/According to A/)).toBeTruthy();
  expect(screen.getByRole("link", { name: /A/ })).toBeTruthy();
  expect(screen.queryByText(/معلومات غير كافية|Not enough/i)).toBeNull();
});

it("saves the fact-checker's own verdict only with a label and a reason", async () => {
  const onVerdict = show();
  fireEvent.click(button(/أضف حكمك|Add your verdict/));
  const save = button(/احفظ الحكم|Save the verdict/) as HTMLButtonElement;
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " Old photo. " } });
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getAllByRole("radio")[2]!);
  fireEvent.click(save);
  await waitFor(() => expect(onVerdict).toHaveBeenCalledWith("misleading", "Old photo."));
});

it("keeps the form and says why when saving fails", async () => {
  show(
    RUN,
    vi.fn(async () => {
      throw new Error("Could not save.");
    }),
  );
  fireEvent.click(button(/أضف حكمك|Add your verdict/));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Old photo." } });
  fireEvent.click(screen.getAllByRole("radio")[0]!);
  fireEvent.click(button(/احفظ الحكم|Save the verdict/));
  expect((await screen.findByRole("alert")).textContent).toBe("Could not save.");
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Old photo.");
});

it("shows a saved verdict, which can be changed", () => {
  show({
    ...RUN,
    decisions: [{ point: "research", action: "label", label: "false", reason: "Seen in 2015." }],
  });
  expect(screen.getByText("Seen in 2015.")).toBeTruthy();
  fireEvent.click(button(/غيّر حكمك|Change it/));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Seen in 2015.");
});

it("offers only the pauses that exist", () => {
  const of = (type: "general" | "health", research: boolean) =>
    (["search", "verdict"] as const).filter((x) => offersChoice(x, type, research));
  expect(of("general", false)).toEqual(["search", "verdict"]);
  expect(of("general", true)).toEqual(["search"]);
  expect(of("health", false)).toEqual(["verdict"]);
  expect(of("health", true)).toEqual(["search"]); // research only for health claims too (#51)
});

it("tells no verdict apart from not enough information", () => {
  render(
    <I18nProvider>
      <VerdictBadge verdict={null} />
    </I18nProvider>,
  );
  expect(screen.getByText(/بلا حكم|No verdict/)).toBeTruthy();
});

it("shows only the choices that apply, for general and health claims", async () => {
  const onSubmit = vi.fn(async () => {});
  // The page says which claim type it is (general and health claims have their own page)
  const form = (claimType: "general" | "health") => (
    <I18nProvider>
      <Composer claimType={claimType} onSubmit={onSubmit} initialText="a claim" />
    </I18nProvider>
  );
  const { rerender } = render(form("general"));
  const open = async (name: RegExp) => {
    fireEvent.keyDown(button(name), { key: "Enter" });
    await screen.findByRole("menu");
  };
  const close = async () => {
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  };
  await open(/تلقائي|Auto/);
  expect(screen.getAllByRole("menuitem")).toHaveLength(2);
  fireEvent.click(screen.getByRole("menuitemradio", { name: /بحث فقط|Research only/ }));
  expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  expect(screen.getByRole("menuitem", { name: /بعد البحث|After the search/ })).toBeTruthy();
  await close();
  rerender(form("health"));
  // Health keeps research only, with its search pause and the health hint (#51)
  await open(/بحث فقط|Research only/);
  expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  expect(screen.getByText(/المواقع الصحية الموثوقة|trusted health sites/)).toBeTruthy();
  fireEvent.click(screen.getByRole("menuitemradio", { name: /فحص كامل|Full fact-check/ }));
  expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  expect(screen.queryByRole("menuitem", { name: /بعد البحث|After the search/ })).toBeNull();
  await close();
  fireEvent.click(button(/ابدأ الفحص|Start fact-check/));
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ claimType: "health", researchOnly: false, reviewer: true }),
    ),
  );
});
