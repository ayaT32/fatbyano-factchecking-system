import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/components/factcheck/composer";
import { PauseCard } from "@/components/factcheck/pause-card";
import {
  EMPTY_DRAFT,
  draftReady,
  searchAnswer,
  searchPauseInfo,
  siteOf,
  sourceState,
} from "@/lib/factcheck/search-pause";
import type { Answer, Pause } from "@/lib/factcheck/types";
import { I18nProvider } from "@/lib/i18n";

afterEach(cleanup);

// The pause after the search (DECISIONS.md #46; DEFAME DECISIONS.md #71)
const source = (number: number, search: number, extra = {}) => ({
  number,
  search,
  url: `https://site${number}.org/x`,
  title: `Title ${number}`,
  publisher: "Site",
  date: "2019-01-02",
  stance: "contradictory",
  relevance: 5,
  credibility: 0.68,
  image_match: null,
  snippet_only: false,
  seen_only: false,
  summary: `Summary ${number}`,
  ...extra,
});
const CONTEXT = {
  allowed: ["continue", "search", "feedback"],
  Searches: [
    { number: 1, query: "flood photo", type: "text", mode: "search", n_sources: 2, error: null },
    { number: 2, query: "flood Libya", type: "text", mode: "search", n_sources: 1, error: null },
    { number: 3, query: null, type: "image", mode: null, n_sources: 0, error: "TimeoutError" },
  ],
  Sources: [
    source(1, 1, {
      summary:
        '[Page could not be loaded; based on the search title and snippet only.] ملخص\nQuote from the page: "نص حرفي"',
      snippet_only: true,
    }),
    source(2, 1, { image_match: "exact" }),
    source(3, 2, { stance: null, credibility: null }),
  ],
  "Other tools": [{ action: "detect_manipulation(image=<image:1>)", result: "No edit found." }],
  "Search changes left": 3,
};
const INFO = searchPauseInfo(CONTEXT);
const pause = (context: Record<string, unknown> = CONTEXT): Pause => ({
  id: "p1",
  point: "search",
  context,
  allowed: context["allowed"] as Pause["allowed"],
  askedAt: "2026-12-21T10:00:00Z",
});

function show(context?: Record<string, unknown>, onAnswer = vi.fn(async (_: Answer) => {})) {
  window.localStorage.setItem("lang", "en");
  render(
    <I18nProvider>
      <PauseCard pause={pause(context)} mode="search" claimId="c1" onAnswer={onAnswer} />
    </I18nProvider>,
  );
  return onAnswer;
}
const byText = (ar: string, en: string) => new RegExp(`${ar}|${en}`);
const button = (ar: string, en: string) => screen.getByRole("button", { name: byText(ar, en) });
const box = (n: number) => screen.getByRole("checkbox", { name: `Title ${n}` });
const own = () =>
  fireEvent.click(screen.getByRole("radio", { name: byText("بحث بكلماتي", "My own searches") }));
const reword = (n: number, text: string) =>
  fireEvent.change(screen.getByLabelText(byText(`أعد صياغة البحث ${n}`, `Reword search ${n}`)), {
    target: { value: text },
  });

describe("reading DEFAME's search results", () => {
  it("turns DEFAME's English notes into badges and a separate quote", () => {
    expect(INFO.sources[0]).toMatchObject({ summary: "ملخص", quote: "نص حرفي", snippetOnly: true });
    expect(INFO.sources[1]).toMatchObject({ stance: "refutes", imageMatch: "exact" });
    expect(INFO.sources[2]).not.toHaveProperty("stance");
    expect(INFO.searches[2]).toMatchObject({ type: "image", error: "TimeoutError" });
  });

  it("survives an empty or odd context", () => {
    expect(searchPauseInfo({})).toMatchObject({ searches: [], sources: [], changesLeft: 0 });
    expect(searchPauseInfo({ Sources: ["x", null] }).sources).toEqual([]);
  });
});

describe("the answer", () => {
  it("keeps every source when nothing is changed", () => {
    expect(searchAnswer(INFO, EMPTY_DRAFT)).toEqual({ action: "continue", keep: [1, 2, 3] });
  });

  it("replaces a reworded search's sources, but not those of other searches", () => {
    const draft = { ...EMPTY_DRAFT, choice: "search" as const, edits: { 1: "flood  2019" } };
    expect(searchAnswer(INFO, draft)).toEqual({
      action: "search",
      queries: [{ text: "flood 2019", replaces: 1 }],
      keep: [3],
    });
    expect(sourceState(INFO.sources[0]!, INFO, draft)).toBe("replaced");
    // Ticked again: kept. "Don't show again": removed for good.
    const picked = { ...draft, ticks: { 1: true }, blocked: [2], reasons: { 2: "a parody" } };
    expect(searchAnswer(INFO, picked)).toMatchObject({
      keep: [1, 3],
      block: [2],
      reasons: { "2": "a parody" },
    });
  });

  it("hides a whole site, with its subdomains", () => {
    const info = searchPauseInfo({
      Sources: ["https://www.blog.org/a", "https://m.blog.org/b", "https://notblog.org/c"].map(
        (url, i) => source(i + 1, 1, { url }),
      ),
    });
    expect(siteOf("https://www.Blog.org/a")).toBe("blog.org");
    expect(searchAnswer(info, { ...EMPTY_DRAFT, blockedSites: ["blog.org"] })).toEqual({
      action: "continue",
      keep: [3],
      block: [1, 2],
      block_sites: ["blog.org"],
    });
  });

  it("doesn't count an unchanged search, or edits left behind after closing the search box", () => {
    const edits = { 1: " flood   photo " };
    expect(draftReady(INFO, { ...EMPTY_DRAFT, choice: "search", edits })).toBe(false);
    expect(searchAnswer(INFO, { ...EMPTY_DRAFT, edits: { 1: "other" } }).keep).toEqual([1, 2, 3]);
  });

  it("allows at most three searches at a time", () => {
    const draft = { ...EMPTY_DRAFT, choice: "search" as const, added: ["a", "b", "c"] };
    expect(draftReady(INFO, draft)).toBe(true);
    expect(draftReady(INFO, { ...draft, edits: { 1: "d" } })).toBe(false);
  });
});

describe("checking Facebook and Instagram matches (DEFAME #103)", () => {
  const info = searchPauseInfo({
    ...CONTEXT,
    Sources: [
      source(1, 1, { image_match: "exact", seen_only: true, needs_check: true }),
      source(2, 1, { image_match: "exact" }),
    ],
  });
  it("sends only the checks the fact-checker made", () => {
    expect(info.sources.map((s) => s.needsCheck)).toEqual([true, false]);
    expect(searchAnswer(info, EMPTY_DRAFT)).toEqual({ action: "continue", keep: [1, 2] });
    expect(searchAnswer(info, { ...EMPTY_DRAFT, photoChecks: { 1: "same" } })).toEqual({
      action: "continue",
      keep: [1, 2],
      photo_checks: { "1": "same" },
    });
  });
  it("drops a post that doesn't show the photo", () => {
    const draft = { ...EMPTY_DRAFT, photoChecks: { 1: "not_same" as const } };
    expect(sourceState(info.sources[0]!, info, draft)).toBe("removed");
    expect(searchAnswer(info, draft)).toMatchObject({ keep: [2], photo_checks: { "1": "not_same" } });
  });
  it("never sends a check for a source that doesn't need one", () => {
    expect(searchAnswer(info, { ...EMPTY_DRAFT, photoChecks: { 2: "same" } })).toEqual({
      action: "continue",
      keep: [1, 2],
    });
  });
});

describe("the card", () => {
  it("continues without the unticked source, with its reason", async () => {
    const onAnswer = show();
    fireEvent.click(box(2));
    fireEvent.change(screen.getByLabelText(byText("سبب الحذف", "Reason for removing")), {
      target: { value: "a parody" },
    });
    fireEvent.click(button("تابع بالمصادر المحددة", "Continue with the ticked sources"));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "continue",
        keep: [1, 3],
        block: [2],
        reasons: { "2": "a parody" },
      }),
    );
  });

  it("starts with every source ticked, and says on each what that means", () => {
    show();
    expect([1, 2, 3].map((n) => box(n).getAttribute("aria-checked"))).toEqual([
      "true",
      "true",
      "true",
    ]);
    fireEvent.click(box(1));
    expect(screen.getAllByText(/^(يُستخدم في الحكم|Used for the verdict)$/)).toHaveLength(2);
    expect(screen.getAllByText(/^(لا يُستخدم في الحكم|Not used for the verdict)$/)).toHaveLength(1);
  });

  it("unticks a reworded search's sources as the words change, and explains it", () => {
    show();
    own();
    const note = () => screen.queryByText(/فأُزيلت العلامة|old results were unticked/);
    expect(note()).toBeNull();
    reword(1, "flood 2019");
    expect(box(1).getAttribute("aria-checked")).toBe("false");
    expect(box(3).getAttribute("aria-checked")).toBe("true");
    expect(note()).not.toBeNull();

    // "Don't show again", then ticking it uses it after all
    fireEvent.click(
      screen.getAllByRole("button", { name: byText("لا تُظهره مجدداً", "Don't show again") })[0]!,
    );
    expect(screen.getAllByLabelText(byText("سبب الحذف", "Reason for removing"))).toHaveLength(1);
    fireEvent.click(box(1));
    expect(box(1).getAttribute("aria-checked")).toBe("true");
    reword(1, "flood photo");
    expect(note()).toBeNull();
  });

  it("sends the searches, and shows DEFAME's message if they are refused", async () => {
    const onAnswer = show(
      undefined,
      vi.fn(async () => {
        throw new Error("The search was already run.");
      }),
    );
    own();
    fireEvent.click(button("أضف بحثاً", "Add a search"));
    fireEvent.change(screen.getByLabelText(byText("بحث جديد 1", "New search 1")), {
      target: { value: "درنة 2023" },
    });
    fireEvent.click(button("ابحث \\(1\\)", "Search \\(1\\)"));
    expect((await screen.findByRole("alert")).textContent).toContain("already run");
    expect(onAnswer).toHaveBeenCalledWith({
      action: "search",
      queries: [{ text: "درنة 2023" }],
      keep: [1, 2, 3],
    });
    expect(button("ابحث \\(1\\)", "Search \\(1\\)").hasAttribute("disabled")).toBe(false);
  });

  it("only continues once the changes are used up, and warns when no source is left", () => {
    show({ ...CONTEXT, allowed: ["continue"], "Search changes left": 0 });
    expect(screen.queryByRole("radio")).toBeNull();
    [1, 2, 3].forEach((n) => fireEvent.click(box(n)));
    expect(screen.getByText(/لن يبقى أي مصدر|No source is left/)).toBeTruthy();
  });

  it("offers this page or its whole site, and goes back", () => {
    show({
      ...CONTEXT,
      Sources: [source(1, 1), source(2, 2, { url: "https://site1.org/other" }), source(3, 2)],
    });
    fireEvent.click(box(1));
    const site = () => screen.getAllByRole("radio", { name: /site1\.org/ })[0]!;
    expect(box(2).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(site());
    expect(box(2).getAttribute("aria-checked")).toBe("false");
    expect(box(3).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getAllByRole("radio", { name: byText("هذه الصفحة", "This page") })[0]!);
    expect(box(1).getAttribute("aria-checked")).toBe("false");
    expect(box(2).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(site());
    fireEvent.click(box(2)); // ticking one of its pages lets the site back in
    expect(box(2).getAttribute("aria-checked")).toBe("true");
  });

  it("blocks a site for every claim only with a reason (#53)", async () => {
    const onAnswer = show({
      ...CONTEXT,
      Sources: [source(1, 1), source(2, 2, { url: "https://site1.org/other" }), source(3, 2)],
    });
    fireEvent.click(box(1));
    fireEvent.click(
      screen.getAllByRole("radio", {
        name: byText("الموقع في كل الادعاءات", "The site, in every claim"),
      })[0]!,
    );
    expect(box(2).getAttribute("aria-checked")).toBe("false"); // the site's other page goes too
    expect(screen.getAllByText(/لكل الفريق|the whole team/).length).toBeGreaterThan(0);
    const send = () => button("تابع بالمصادر المحددة", "Continue with the ticked sources");
    expect(send().hasAttribute("disabled")).toBe(true); // a reason is required
    fireEvent.change(screen.getAllByLabelText(byText("سبب الحذف", "Reason for removing"))[0]!, {
      target: { value: "Satire site" },
    });
    expect(send().hasAttribute("disabled")).toBe(false);
    fireEvent.click(send());
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        block_sites: ["site1.org"], // blocked in this claim too
        blockForever: [{ site: "site1.org", reason: "Satire site" }],
      }),
    );
  });

  it("forgets the permanent block when the site comes back (#53)", () => {
    const info = searchPauseInfo({ Sources: [source(1, 1)] });
    const draft = {
      ...EMPTY_DRAFT,
      blockedSites: [],
      forever: ["site1.org"],
      reasons: { 1: "x y z" },
    };
    expect(searchAnswer(info, draft)).not.toHaveProperty("blockForever");
    expect(draftReady(info, { ...draft, blockedSites: ["site1.org"], reasons: { 1: "no" } })).toBe(
      false,
    );
  });

  it("shows the images found, and similar ones only when asked", () => {
    const images = [
      { url: "https://a.org/i.jpg", match: "exact", page: "https://a.org/1", title: "Flood" },
      { url: "https://b.org/crop.jpg", match: "partial", page: null, title: null },
      { url: "https://lookaside.fbsbx.com/s.jpg", match: "similar", page: null, title: null },
      { url: "javascript:alert(1)", match: "exact", page: null, title: null },
    ];
    show({ ...CONTEXT, Searches: [{ ...CONTEXT.Searches[2], error: null, images }], Sources: [] });
    const links = () => screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links()).toEqual(["https://a.org/1", "https://b.org/crop.jpg"]);
    fireEvent.click(button("صور مشابهة", "Similar images"));
    expect(links()).toContain("https://lookaside.fbsbx.com/s.jpg");
    expect(screen.getByText("Facebook")).toBeTruthy();
    // A site that blocks its picture: a note in its place, still linked
    fireEvent.error(document.querySelector("img")!);
    expect(screen.getByText(/تعذّر عرضها|Can't be shown/)).toBeTruthy();
    expect(links()[0]).toBe("https://a.org/1");
  });

  it("says why a reworded search has no sources left", () => {
    const [first, ...others] = CONTEXT.Searches;
    show({ ...CONTEXT, Sources: [], Searches: [{ ...first, n_dropped: 2 }, ...others] });
    expect(screen.getAllByText(/اخترتَ عدم استخدام|You chose not to use/)).toHaveLength(1);
    expect(screen.getAllByText(/لم يُعثر على مصدر مفيد|No useful source was found/)).toHaveLength(
      1,
    );
  });

  it("finishes without pauses, but still without the removed source", async () => {
    const onAnswer = show();
    fireEvent.click(box(1));
    fireEvent.click(button("وأكمل هذا الادعاء دون توقف", "finish this claim without pauses"));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "continue",
        keep: [2, 3],
        block: [1],
        mode: "auto",
      }),
    );
  });
});

describe("the tick box", () => {
  it("is offered for general claims only", async () => {
    const onSubmit = vi.fn(async () => {});
    const form = (claimType: "general" | "health") => (
      <I18nProvider>
        <Composer claimType={claimType} onSubmit={onSubmit} initialText="a claim" />
      </I18nProvider>
    );
    const { rerender } = render(form("general"));
    fireEvent.keyDown(screen.getByRole("button", { name: byText("تلقائي", "Auto") }), {
      key: "Enter",
    });
    const item = await screen.findByRole("menuitem", {
      name: byText("بعد البحث", "After the search"),
    });
    fireEvent.click(item);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    rerender(form("health"));
    fireEvent.click(button("ابدأ الفحص", "Start fact-check"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ claimType: "health", mode: "auto" }),
    );
  });
});

it("research only: speaks of the summary, never of a verdict or the Reviewer", () => {
  window.localStorage.setItem("lang", "en");
  const { container } = render(
    <I18nProvider>
      <PauseCard
        pause={pause()}
        mode="search"
        claimId="c1"
        researchOnly
        onAnswer={async () => {}}
      />
    </I18nProvider>,
  );
  for (const checkbox of screen.getAllByRole("checkbox", { name: /Title/ }))
    if (checkbox.getAttribute("aria-checked") === "true") fireEvent.click(checkbox);
  expect(container.textContent).toMatch(/summary|الملخص/);
  expect(container.textContent).not.toMatch(/verdict|Reviewer|NEI|الحكم|المراجع/);
});
