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
// The images a search was run with are shown through signed links (DEFAME #94)
const signed = vi.fn(async (path: string) => ({
  data: { signedUrl: `https://signed.example/${path}` },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: (path: string) => signed(path) }) } },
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

describe("a collage or screenshot: each photo searched on its own (DEFAME #91)", () => {
  const LEFT = [0, 0.3, 0.5, 0.6];
  const RIGHT = [0.5, 0.3, 0.5, 0.6];
  const COLLAGE = {
    ...CONTEXT,
    Searches: [
      {
        ...CONTEXT.Searches[0],
        panels: [
          { number: 1, label: "a tank", box: LEFT },
          { number: 2, label: "a yellow truck", box: RIGHT },
        ],
        images: [
          { url: FOUND, match: "exact", page: "https://news.example/a", panel: 1 },
          { url: "https://images.example/truck.jpg", match: "similar", panel: 2 },
        ],
      },
    ],
  };

  it("reads the photos and which photo each image was found for", () => {
    const search = searchPauseInfo(COLLAGE).searches[0]!;
    expect(search.panels.map((p) => p.label)).toEqual(["a tank", "a yellow truck"]);
    expect(search.images.map((i) => i.panel)).toEqual([1, 2]);
  });

  it("needs the photos to change before the claim's image is searched again", () => {
    const detected = searchPauseInfo(COLLAGE).searches[0]!.panels;
    const same = { base: "original", erase: [], panels: detected.map(({ box }) => ({ box })) };
    expect(imageReady(same, detected)).toBe(false);
    expect(imageReady({ ...same, panels: [] }, detected)).toBe(true); // the whole image
    expect(imageReady({ ...same, panels: same.panels.slice(1) }, detected)).toBe(true);
  });

  it("shows what was found for each photo", () => {
    show(COLLAGE);
    expect(screen.getByText(/2 photos, each searched on its own/)).toBeTruthy();
    expect(screen.getByText("Photo 1 of 2")).toBeTruthy();
    expect(screen.getByText("Photo 2 of 2")).toBeTruthy();
  });

  it("drops a photo and searches the others", async () => {
    const onAnswer = show(COLLAGE);
    fireEvent.click(screen.getByRole("button", { name: "Search with another image" }));
    fireEvent.click(screen.getByRole("button", { name: "The claim's image" }));
    const send = screen.getByRole("button", { name: "Search with this image" });
    expect((send as HTMLButtonElement).disabled).toBe(true); // already searched as these photos
    fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    fireEvent.click(send);
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "image",
        image: { base: "original", panels: [{ box: RIGHT, label: "a yellow truck" }] },
        keep: [1],
      }),
    );
  });

  it("marks a missed photo by dragging, or searches the whole image", async () => {
    const onAnswer = show(COLLAGE);
    fireEvent.click(screen.getByRole("button", { name: "Search with another image" }));
    fireEvent.click(screen.getByRole("button", { name: "The claim's image" }));
    const area = frame();
    fireEvent.pointerDown(area, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(area, { clientX: 100, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(area, { clientX: 100, clientY: 20, pointerId: 1 });
    expect(screen.getByText(/3 photo\(s\) will each be searched/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Search the whole image" }));
    fireEvent.click(screen.getByRole("button", { name: "Search with this image" }));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({
        action: "image",
        image: { base: "original", panels: [] },
        keep: [1],
      }),
    );
  });
});

describe("the images a search was run with (DEFAME #94)", () => {
  it("shows the whole image searched with", async () => {
    show({
      ...CONTEXT,
      Searches: [
        {
          ...CONTEXT.Searches[0],
          searched: [{ panel: null, label: "", path: "u1/searched/c1/a.jpg" }],
        },
      ],
    });
    const img = (await screen.findByAltText("The image searched with")) as HTMLImageElement;
    expect(img.src).toBe("https://signed.example/u1/searched/c1/a.jpg");
    expect(screen.getByText("Searched with this image")).toBeTruthy();
  });

  it("shows each photo of a collage as it was searched, next to what was found for it", async () => {
    show({
      ...CONTEXT,
      Searches: [
        {
          ...CONTEXT.Searches[0],
          panels: [
            { number: 1, label: "a tank", box: [0, 0, 0.5, 1] },
            { number: 2, label: "a truck", box: [0.5, 0, 0.5, 1] },
          ],
          images: [{ url: FOUND, match: "exact", page: "https://news.example/a", panel: 1 }],
          searched: [
            { panel: 1, label: "a tank", path: "u1/searched/c1/p1.jpg" },
            { panel: 2, label: "a truck", path: "u1/searched/c1/p2.jpg" },
          ],
        },
      ],
    });
    const two = (await screen.findByAltText("Photo 2 as searched")) as HTMLImageElement;
    expect(two.src).toBe("https://signed.example/u1/searched/c1/p2.jpg");
    expect(screen.getByAltText("Photo 1 as searched")).toBeTruthy();
    expect(screen.getByText("No images were found for this photo.")).toBeTruthy(); // photo 2
    expect(screen.queryByText("Searched with this image")).toBeNull();
  });
});
