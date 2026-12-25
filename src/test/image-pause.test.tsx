import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PauseCard } from "@/components/factcheck/pause-card";
import {
  boxBetween,
  imageReady,
  searchAnswer,
  searchPauseInfo,
  EMPTY_DRAFT,
} from "@/lib/factcheck/search-pause";
import type { Answer, Pause } from "@/lib/factcheck/types";
import { I18nProvider } from "@/lib/i18n";

// The image pause after the reverse image search (DECISIONS.md #50; DEFAME DECISIONS.md #78)
const findImageText = vi.fn();
vi.mock("@/lib/factcheck/server.functions", () => ({
  findImageText: (args: unknown) => findImageText(args),
}));

afterEach(() => {
  cleanup();
  findImageText.mockReset();
});

const FOUND = "https://images.example/found.jpg";
const CONTEXT = {
  allowed: ["continue", "image"],
  Searches: [
    {
      number: 1,
      query: null,
      type: "image",
      mode: null,
      n_sources: 1,
      error: null,
      images: [{ url: FOUND, match: "exact", page: "https://news.example/a", title: "News" }],
    },
  ],
  Sources: [
    {
      number: 1,
      search: 1,
      url: "https://news.example/a",
      title: "News",
      image_match: "exact",
      snippet_only: false,
      seen_only: false,
      summary: "Where the image appeared.",
    },
  ],
  "Image changes left": 3,
};
const pause = (context: Record<string, unknown> = CONTEXT): Pause => ({
  id: "p2",
  point: "Search changes left" in context ? "search" : "image",
  context,
  allowed: context["allowed"] as Pause["allowed"],
  askedAt: "2026-12-22T10:00:00Z",
});

function show(context?: Record<string, unknown>, onAnswer = vi.fn(async (_: Answer) => {})) {
  window.localStorage.setItem("meeno-lang", "en");
  render(
    <I18nProvider>
      <PauseCard
        pause={pause(context)}
        mode="search"
        claimId="c1"
        claimImageUrl="https://storage.example/claim.png"
        onAnswer={onAnswer}
      />
    </I18nProvider>,
  );
  return onAnswer;
}

// jsdom has no PointerEvent: without one, a drag carries no coordinates
if (!("PointerEvent" in window)) {
  class PointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  Object.assign(window, { PointerEvent });
}

/** The editor's drawing area, 200 x 100 pixels on the screen. */
function frame() {
  const area = screen.getByAltText("The chosen image").parentElement!;
  area.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect;
  area.setPointerCapture = () => {};
  return area;
}

describe("the image pause's rules", () => {
  it("reads the changes left and DEFAME's note", () => {
    const info = searchPauseInfo({
      ...CONTEXT,
      Note: "The last image could not be used: it could not be downloaded from its website.",
    });
    expect(info.imageChangesLeft).toBe(3);
    expect(info.imageError).toBe("it could not be downloaded from its website.");
    expect(info.noNewSearches).toBe(false);
    expect(info.searches[0]!.images[0]!.url).toBe(FOUND);
  });

  it("draws a box from either corner, inside the image", () => {
    expect(boxBetween([0.8, 0.9], [0.2, 0.1])).toEqual([0.2, 0.1, 0.6000000000000001, 0.8]);
    expect(boxBetween([-0.5, 0.5], [0.5, 2])).toEqual([0, 0.5, 0.5, 0.5]);
  });

  it("needs a change to the claim's own image, but not to a found one", () => {
    expect(imageReady({ base: "original", erase: [] })).toBe(false);
    expect(imageReady({ base: "original", crop: [0, 0, 0.5, 0.5], erase: [] })).toBe(true);
    expect(imageReady({ base: FOUND, erase: [] })).toBe(true);
    const info = searchPauseInfo(CONTEXT);
    expect(searchAnswer(info, EMPTY_DRAFT, { base: FOUND, erase: [] })).toEqual({
      action: "image",
      image: { base: FOUND },
      keep: [1],
    });
    expect(searchAnswer(info, EMPTY_DRAFT, null)).toEqual({ action: "continue", keep: [1] });
  });
});

describe("the image pause card", () => {
  it("shows the reverse image search, without the text search's choices", () => {
    show();
    expect(screen.getByText("Check the reverse image search results")).toBeTruthy();
    expect(screen.queryByText("My own searches")).toBeNull();
    expect(screen.getByText("Image searches left: 3")).toBeTruthy();
  });

  it("searches with a found image as it is", async () => {
    const onAnswer = show();
    fireEvent.click(screen.getByRole("button", { name: "Search with another image" }));
    fireEvent.click(screen.getByRole("button", { name: "Search with this image" }));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({ action: "image", image: { base: FOUND }, keep: [1] }),
    );
  });

  it("crops the claim's own image, which can't be searched unchanged", async () => {
    const onAnswer = show();
    fireEvent.click(screen.getByRole("button", { name: "Search with another image" }));
    fireEvent.click(screen.getByRole("button", { name: "The claim's image" }));
    const send = screen.getByRole("button", { name: "Search with this image" });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    const area = frame();
    fireEvent.pointerDown(area, { clientX: 20, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(area, { clientX: 120, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(area, { clientX: 120, clientY: 60, pointerId: 1 });
    expect((send as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "image",
        image: { base: "original", crop: [0.1, 0.1, 0.5, 0.5] },
        keep: [1],
      }),
    );
  });

  it("finds the text and paints over the chosen boxes", async () => {
    findImageText.mockResolvedValue([
      { text: "عاجل", box: [0.1, 0.1, 0.3, 0.1] },
      { text: "Breaking", box: [0.5, 0.8, 0.3, 0.1] },
    ]);
    const onAnswer = show();
    fireEvent.click(screen.getByRole("button", { name: "Search with another image" }));
    fireEvent.click(screen.getByRole("button", { name: "The claim's image" }));
    fireEvent.click(screen.getByRole("radio", { name: "Remove text" }));
    fireEvent.click(screen.getByRole("button", { name: "Find the text in the image" }));
    await screen.findByLabelText("Paint over: عاجل");
    expect(findImageText).toHaveBeenCalledWith({ data: { claimId: "c1", base: "original" } });
    fireEvent.click(screen.getByLabelText("Paint over: عاجل"));
    fireEvent.click(screen.getByRole("button", { name: "Search with this image" }));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "image",
        image: { base: "original", erase: [[0.1, 0.1, 0.3, 0.1]] },
        keep: [1],
      }),
    );
  });

  it("says at the text pause that the reverse image search comes next", () => {
    const { Searches: _s, ...rest } = CONTEXT;
    show({
      ...rest,
      allowed: ["continue", "search", "feedback"],
      Searches: [{ number: 1, query: "flood", type: "text", n_sources: 0, error: null }],
      Sources: [],
      "Search changes left": 3,
      "Image search next": true,
    });
    expect(screen.getByText(/reverse image search for the claim.s image comes next/)).toBeTruthy();
    expect(screen.getByText("Check the search results before the analysis")).toBeTruthy();
  });

  it("says why the last image failed, and when no image searches are left", () => {
    show({
      ...CONTEXT,
      allowed: ["continue"],
      "Image changes left": 0,
      Note: "The last image could not be used: it could not be downloaded from its website.",
    });
    expect(screen.getByRole("alert").textContent).toContain("it could not be downloaded");
    expect(screen.queryByRole("button", { name: "Search with another image" })).toBeNull();
    expect(screen.getByText(/All image searches have been used/)).toBeTruthy();
  });
});

describe("a repeated image search (#52)", () => {
  const NEW = "https://images.example/new.jpg";
  const again = (images: string[], sources: number) => ({
    ...CONTEXT,
    Searches: [
      CONTEXT.Searches[0],
      {
        ...CONTEXT.Searches[0],
        number: 2,
        n_sources: sources,
        images: images.map((url) => ({ url, match: "partial" })),
        searched_with: { base: "original", erased: 8, cropped: true },
      },
    ],
    Sources: [
      ...CONTEXT.Sources,
      ...(sources
        ? [{ ...CONTEXT.Sources[0], number: 2, search: 2, url: "https://other.example/b" }]
        : []),
    ],
    "Image changes left": 2,
  });

  it("comes first, says which image it used, and tags what is new", () => {
    show(again([FOUND, NEW], 1));
    const titles = screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent);
    expect(titles[0]).toMatch(
      /Your image search 1: the claim's image, 8 text box\(es\) removed, cropped/,
    );
    expect(titles[1]).toMatch(/The agent's search for the claim's image/);
    expect(screen.getByRole("status").textContent).toMatch(/1 new page\(s\) and 1 new image\(s\)/);
    expect(screen.getAllByText("New")).toHaveLength(1); // only the image search 1 didn't show
  });

  it("says so when it found nothing new", () => {
    show(again([FOUND], 0));
    expect(screen.getByRole("status").textContent).toMatch(/found no new pages or images/);
    expect(screen.queryByText("New")).toBeNull();
  });
});
