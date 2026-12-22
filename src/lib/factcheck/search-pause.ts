/**
 * The pause after the search (DECISIONS.md #46; DEFAME DECISIONS.md #71): what DEFAME shows, and
 * the answer built from what the fact-checker changed. No React here, so the rules can be tested.
 */
import type { Answer } from "./types";

export const MAX_QUERIES = 3; // as DEFAME's MAX_HUMAN_QUERIES

/** An image the reverse image search found (DECISIONS.md #47). */
export interface FoundImage {
  url: string;
  /** similar: it looks alike, but may be another photo */
  match: "exact" | "partial" | "similar";
  /** A page it is on, if known */
  page?: string;
  title?: string;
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
  return [{ url, match, ...(page ? { page } : {}), ...(title ? { title } : {}) }];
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
        ...splitSummary(String(r["summary"] ?? "")),
      };
    }),
    tools: rows(context["Other tools"]).map((r) => ({
      action: String(r["action"] ?? ""),
      result: String(r["result"] ?? ""),
    })),
    changesLeft: Number(context["Search changes left"] ?? 0),
    noNewSearches: str(context["Note"]) !== undefined,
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
  reasons: Record<number, string>;
}

export const EMPTY_DRAFT: SearchDraft = {
  choice: null,
  edits: {},
  added: [],
  guidance: "",
  ticks: {},
  blocked: [],
  blockedSites: [],
  reasons: {},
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
  const reworded = draftQueries(info, draft).some(
    (q) => "replaces" in q && q.replaces === source.search,
  );
  if (draft.ticks[source.number] ?? !reworded) return "kept";
  return reworded ? "replaced" : "removed";
}

/** The answer for DEFAME. */
export function searchAnswer(info: SearchPauseInfo, draft: SearchDraft): Answer {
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
  const sources = {
    keep: numbers("kept"),
    ...(block.length ? { block } : {}),
    ...(draft.blockedSites.length ? { block_sites: draft.blockedSites } : {}),
    ...(Object.keys(reasons).length ? { reasons } : {}),
  };
  if (draft.choice === "search")
    return { action: "search", queries: draftQueries(info, draft), ...sources };
  if (draft.choice === "feedback")
    return { action: "feedback", text: draft.guidance.trim(), ...sources };
  return { action: "continue", ...sources };
}

/** Whether the answer can be sent. */
export function draftReady(info: SearchPauseInfo, draft: SearchDraft): boolean {
  if (draft.choice === "search") {
    const n = draftQueries(info, draft).length;
    return n > 0 && n <= MAX_QUERIES;
  }
  return draft.choice === null || draft.guidance.trim().length >= 3;
}
