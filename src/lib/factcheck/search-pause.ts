/**
 * The pause after the search (DECISIONS.md #46; DEFAME DECISIONS.md #71): what DEFAME shows, and
 * the answer built from what the fact-checker changed. No React here, so the rules can be tested.
 */
import type { Answer, Box, ImageChoice, PhotoCheck } from "./types";

export const MAX_QUERIES = 3; // as DEFAME's MAX_HUMAN_QUERIES

/** An image the reverse image search found (DECISIONS.md #47). */
export interface FoundImage {
  url: string;
  /** similar: it looks alike, but may be another photo */
  match: "exact" | "partial" | "similar";
  /** A page it is on, if known */
  page?: string;
  title?: string;
  /** A collage: the photo (1, 2, ...) it was found for (#91) */
  panel?: number;
  /** How DEFAME checked the page (DEFAME #101): the photo is in the page itself, only Google's
   * thumbnail could be compared (Facebook, Instagram, pages that could not be opened), or the photo
   * is not in the page's content, so the page is not used */
  check?: "page" | "thumbnail" | "not_on_page" | "unconfirmed" | "human_same";
}

/** One photo of a collage or screenshot, searched on its own (DEFAME #91). */
export interface PhotoPanel {
  number: number;
  label: string;
  box: Box;
}

export interface PauseSearch {
  number: number;
  /** Empty for a reverse image search */
  query: string;
  type: "text" | "image";
  /** Sources the fact-checker replaced or removed at an earlier pause */
  dropped: number;
  images: FoundImage[];
  error?: string;
  /** Image pause (#52): the fact-checker's own image search, with the image and how it was edited.
   * Absent for the agent's search of the claim's image. */
  searchedWith?: { base: string; erased: number; cropped: boolean; panels?: number };
  /** The photos searched one by one, if the image is a collage or screenshot (#91) */
  panels: PhotoPanel[];
  /** The images the search was actually run with, as saved in claim-images (DEFAME #94): one per
   * photo of a collage (with its number), else one (the whole or edited image) */
  searched: SearchedImageRef[];
}

export interface SearchedImageRef {
  panel?: number;
  label: string;
  path: string;
}

export interface PauseSource {
  number: number;
  /** The number of the search that found it */
  search: number;
  url: string;
  title?: string;
  publisher?: string;
  date?: string;
  stance?: "supports" | "refutes" | "neutral";
  /** 0 to 1 */
  credibility?: number;
  imageMatch?: "exact" | "partial";
  snippetOnly: boolean;
  seenOnly: boolean;
  /** A Facebook/Instagram match only a human can check (DEFAME #103) */
  needsCheck: boolean;
  summary: string;
  quote?: string;
}

export interface SearchPauseInfo {
  searches: PauseSearch[];
  sources: PauseSource[];
  tools: { action: string; result: string }[];
  changesLeft: number;
  /** The Planner had no new searches for the fact-checker's guidance */
  noNewSearches: boolean;
  /** Text pause: the reverse image search waits and runs once the fact-checker continues (#50) */
  imageSearchNext: boolean;
  /** Image pause (#50): how often the fact-checker may still search with another image */
  imageChangesLeft: number;
  /** Image pause: why the last image couldn't be used (DEFAME's words) */
  imageError?: string;
}

type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] =>
  Array.isArray(v) ? v.filter((r): r is Row => !!r && typeof r === "object") : [];
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const STANCES: Record<string, PauseSource["stance"]> = {
  supportive: "supports",
  contradictory: "refutes",
  contextual: "neutral",
};

/** A source's summary without DEFAME's English notes, which the card shows as badges and a quote. */
function splitSummary(text: string): { summary: string; quote?: string } {
  const withoutNote = text.replace(
    /^\[(?:Page could not be loaded|Image seen on this page)[^\]]*\]\s*/,
    "",
  );
  const quote = /\n?\s*Quote from the page: "([\s\S]*?)"\s*$/.exec(withoutNote);
  return quote
    ? { summary: withoutNote.slice(0, quote.index).trim(), quote: quote[1]!.trim() }
    : { summary: withoutNote.trim() };
}

const webUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : undefined);

function foundImage(r: Row): FoundImage[] {
  const url = webUrl(r["url"]);
  const match = (["exact", "partial", "similar"] as const).find((m) => m === r["match"]);
  if (!url || !match) return [];
  const [page, title] = [webUrl(r["page"]), str(r["title"])];
  const panel = Number(r["panel"]);
  const check = (["page", "thumbnail", "not_on_page", "unconfirmed", "human_same"] as const).find(
    (c) => c === r["check"],
  );
  return [
    {
      url,
      match,
      ...(page ? { page } : {}),
      ...(title ? { title } : {}),
      ...(panel > 0 ? { panel } : {}),
      ...(check ? { check } : {}),
    },
  ];
}

function searchedWith(v: unknown): Pick<PauseSearch, "searchedWith"> {
  if (!v || typeof v !== "object") return {};
  const r = v as Row;
  const base = str(r["base"]);
  if (!base) return {};
  const panels = typeof r["panels"] === "number" ? { panels: r["panels"] } : {};
  return {
    searchedWith: {
      base,
      erased: Number(r["erased"] ?? 0),
      cropped: r["cropped"] === true,
      ...panels,
    },
  };
}

/** What a repeated image search found that the earlier ones didn't (#52): its sources (a page is
 * listed under the first search that found it) and the images no earlier search showed. */
export function newFindings(info: SearchPauseInfo, search: PauseSearch) {
  const earlier = new Set(
    info.searches
      .filter((s) => s.type === search.type && s.number < search.number)
      .flatMap((s) => s.images.map((i) => i.url)),
  );
  return {
    sources: info.sources.filter((s) => s.search === search.number).length,
    images: new Set(search.images.map((i) => i.url).filter((url) => !earlier.has(url))),
  };
}

export function searchPauseInfo(context: Record<string, unknown>): SearchPauseInfo {
  return {
    searches: rows(context["Searches"]).map((r) => ({
      number: Number(r["number"]),
      query: str(r["query"]) ?? "",
      type: r["type"] === "image" ? "image" : "text",
      dropped: Number(r["n_dropped"] ?? 0),
      images: rows(r["images"]).flatMap(foundImage),
      ...(str(r["error"]) ? { error: str(r["error"])! } : {}),
      ...searchedWith(r["searched_with"]),
      panels: rows(r["panels"]).flatMap(photoPanel),
      searched: rows(r["searched"]).flatMap(searchedImage),
    })),
    sources: rows(context["Sources"]).map((r) => {
      const stance = STANCES[String(r["stance"])];
      const match = r["image_match"];
      return {
        number: Number(r["number"]),
        search: Number(r["search"]),
        url: String(r["url"] ?? ""),
        ...(str(r["title"]) ? { title: str(r["title"])! } : {}),
        ...(str(r["publisher"]) ? { publisher: str(r["publisher"])! } : {}),
        ...(str(r["date"]) ? { date: str(r["date"])! } : {}),
        ...(stance ? { stance } : {}),
        ...(typeof r["credibility"] === "number" ? { credibility: r["credibility"] } : {}),
        ...(match === "exact" || match === "partial" ? { imageMatch: match } : {}),
        snippetOnly: r["snippet_only"] === true,
        seenOnly: r["seen_only"] === true,
        needsCheck: r["needs_check"] === true,
        ...splitSummary(String(r["summary"] ?? "")),
      };
    }),
    tools: rows(context["Other tools"]).map((r) => ({
      action: String(r["action"] ?? ""),
      result: String(r["result"] ?? ""),
    })),
    changesLeft: Number(context["Search changes left"] ?? 0),
    noNewSearches:
      context["Search changes left"] !== undefined && str(context["Note"]) !== undefined,
    imageSearchNext: context["Image search next"] === true,
    imageChangesLeft: Number(context["Image changes left"] ?? 0),
    ...(context["Image changes left"] !== undefined && str(context["Note"])
      ? { imageError: str(context["Note"])!.replace(/^The last image could not be used: /, "") }
      : {}),
  };
}

/** What the fact-checker changed on the card. */
export interface SearchDraft {
  choice: "search" | "feedback" | null;
  /** The reworded text per search number */
  edits: Record<number, string>;
  /** New searches */
  added: string[];
  guidance: string;
  /** Boxes the fact-checker ticked or unticked; the others follow the default */
  ticks: Record<number, boolean>;
  /** "Don't show again" */
  blocked: number[];
  /** "Don't show again" for a whole site */
  blockedSites: string[];
  /** ... of those, the sites blocked for every future claim too (#53); a reason is required */
  forever: string[];
  reasons: Record<number, string>;
  /** The Facebook/Instagram matches the fact-checker opened (DEFAME #103) */
  photoChecks: Record<number, PhotoCheck>;
}

export const EMPTY_DRAFT: SearchDraft = {
  choice: null,
  edits: {},
  added: [],
  guidance: "",
  ticks: {},
  blocked: [],
  blockedSites: [],
  forever: [],
  reasons: {},
  photoChecks: {},
};

/** A page's site, as DEFAME names it: "https://www.jamhara.com/p/1" -> "jamhara.com". */
export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The blocked site this source belongs to (a site includes its subdomains, as in DEFAME). */
export function blockedSiteOf(source: PauseSource, draft: SearchDraft): string | undefined {
  const site = siteOf(source.url);
  return draft.blockedSites.find((b) => site === b || site.endsWith(`.${b}`));
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).join(" ");

/** The searches to run: reworded ones (whose words really changed) and new ones. */
export function draftQueries(info: SearchPauseInfo, draft: SearchDraft) {
  if (draft.choice !== "search") return [];
  const reworded = info.searches.flatMap((s) => {
    const text = words(draft.edits[s.number] ?? "");
    return s.type === "text" && text && text !== words(s.query)
      ? [{ text, replaces: s.number }]
      : [];
  });
  return [
    ...reworded,
    ...draft.added
      .map(words)
      .filter(Boolean)
      .map((text) => ({ text })),
  ];
}

/**
 * kept:     used for the verdict;
 * replaced: its search was reworded, and it wasn't ticked. Dropped, but it may be found again;
 * removed:  the fact-checker rejected it. Dropped, and never shown again for this claim.
 */
export type SourceState = "kept" | "replaced" | "removed";

export function sourceState(
  source: PauseSource,
  info: SearchPauseInfo,
  draft: SearchDraft,
): SourceState {
  if (draft.blocked.includes(source.number) || blockedSiteOf(source, draft)) return "removed";
  if (draft.photoChecks[source.number] === "not_same") return "removed";
  const reworded = draftQueries(info, draft).some(
    (q) => "replaces" in q && q.replaces === source.search,
  );
  if (draft.ticks[source.number] ?? !reworded) return "kept";
  return reworded ? "replaced" : "removed";
}

/** The image edit the fact-checker is preparing at the image pause (#50). */
export interface ImageDraft {
  base: string;
  crop?: Box;
  /** The text boxes to paint over */
  erase: Box[];
  /** The photos to search one by one (#91): undefined = as DEFAME finds them, [] = the whole image */
  panels?: { box: Box; label?: string }[];
}

function photoPanel(r: Row): PhotoPanel[] {
  const box = r["box"];
  if (!Array.isArray(box) || box.length !== 4 || !box.every((v) => typeof v === "number"))
    return [];
  return [{ number: Number(r["number"]), label: str(r["label"]) ?? "", box: box as Box }];
}

function searchedImage(r: Row): SearchedImageRef[] {
  const path = str(r["path"]);
  if (!path) return [];
  const panel = typeof r["panel"] === "number" ? r["panel"] : undefined;
  return [{ ...(panel !== undefined ? { panel } : {}), label: str(r["label"]) ?? "", path }];
}

/** The photos DEFAME found in the claim's image: those of the agent's own image search (#91). */
export function detectedPanels(info: SearchPauseInfo): PhotoPanel[] {
  return info.searches.find((s) => s.type === "image" && !s.searchedWith)?.panels ?? [];
}

const sameBoxes = (a: { box: Box }[], b: { box: Box }[]) =>
  a.length === b.length && a.every((p, i) => p.box.every((v, k) => v === b[i]!.box[k]));

/** Whether there is anything to search with: the claim's own image was already searched as it is,
 * split into the photos DEFAME found (if any). */
export function imageReady(
  image: ImageDraft | null,
  detected: PhotoPanel[] = [],
): image is ImageDraft {
  if (!image) return false;
  if (image.base !== "original" || !!image.crop || image.erase.length > 0) return true;
  return image.panels !== undefined && !sameBoxes(image.panels, detected);
}

export function imageChoice(image: ImageDraft): ImageChoice {
  return {
    base: image.base,
    ...(image.crop ? { crop: image.crop } : {}),
    ...(image.erase.length ? { erase: image.erase } : {}),
    ...(image.panels !== undefined
      ? {
          panels: image.panels.map((p) => ({ box: p.box, ...(p.label ? { label: p.label } : {}) })),
        }
      : {}),
  };
}

/** A box drawn from one corner to the other, as fractions within the image. */
export function boxBetween(a: [number, number], b: [number, number]): Box {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const [x1, x2] = [clamp(Math.min(a[0], b[0])), clamp(Math.max(a[0], b[0]))];
  const [y1, y2] = [clamp(Math.min(a[1], b[1])), clamp(Math.max(a[1], b[1]))];
  return [x1, y1, x2 - x1, y2 - y1];
}

/** The answer for DEFAME. */
export function searchAnswer(
  info: SearchPauseInfo,
  draft: SearchDraft,
  image: ImageDraft | null = null,
): Answer {
  const states = new Map(info.sources.map((s) => [s.number, sourceState(s, info, draft)]));
  const numbers = (state: SourceState) =>
    info.sources.map((s) => s.number).filter((n) => states.get(n) === state);
  const block = numbers("removed");
  const reasons = Object.fromEntries(
    block.flatMap((n) => {
      const reason = draft.reasons[n]?.trim();
      return reason ? [[String(n), reason]] : [];
    }),
  );
  const forever = foreverBlocks(info, draft).filter((b) => b.reason);
  const photoChecks = Object.fromEntries(
    info.sources.flatMap((s) => {
      const check = draft.photoChecks[s.number];
      return s.needsCheck && check ? [[String(s.number), check]] : [];
    }),
  );
  const sources = {
    keep: numbers("kept"),
    ...(block.length ? { block } : {}),
    ...(draft.blockedSites.length ? { block_sites: draft.blockedSites } : {}),
    ...(Object.keys(reasons).length ? { reasons } : {}),
    ...(forever.length ? { blockForever: forever } : {}),
    ...(Object.keys(photoChecks).length ? { photo_checks: photoChecks } : {}),
  };
  if (imageReady(image, detectedPanels(info)))
    return { action: "image", image: imageChoice(image), ...sources };
  if (draft.choice === "search")
    return { action: "search", queries: draftQueries(info, draft), ...sources };
  if (draft.choice === "feedback")
    return { action: "feedback", text: draft.guidance.trim(), ...sources };
  return { action: "continue", ...sources };
}

export const MIN_BLOCK_REASON = 3;

/** The sites to block for every future claim (#53), each with the reason written on one of its
 * removed sources; empty reasons are left out, so draftReady can refuse them. */
export function foreverBlocks(info: SearchPauseInfo, draft: SearchDraft) {
  return draft.forever
    .filter((site) => draft.blockedSites.includes(site))
    .map((site) => {
      const reason =
        info.sources
          .filter((s) => blockedSiteOf(s, draft) === site)
          .map((s) => draft.reasons[s.number]?.trim() ?? "")
          .find((r) => r.length >= MIN_BLOCK_REASON) ?? "";
      return { site, reason };
    });
}

/** Whether the answer can be sent. */
export function draftReady(info: SearchPauseInfo, draft: SearchDraft): boolean {
  if (foreverBlocks(info, draft).some((b) => !b.reason)) return false;
  if (draft.choice === "search") {
    const n = draftQueries(info, draft).length;
    return n > 0 && n <= MAX_QUERIES;
  }
  return draft.choice === null || draft.guidance.trim().length >= 3;
}
