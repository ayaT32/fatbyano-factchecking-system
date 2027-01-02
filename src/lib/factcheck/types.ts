/**
 * The data contract between the fact-check screens and the backend, shaped like the Supabase
 * archive DEFAME writes to (supabase/migrations/*factcheck_archive*, *verdict_mode*, *claim_phase*).
 * The screens show two moments where the human can give feedback: the plan and, at the end, the
 * verdict with its analysis (DECISIONS.md #23), which also covers NEI and a disagreement (DEFAME #93).
 */

/**
 * Where a fact-check pauses for the human: any combination of these choices, ticked per claim
 * (DECISIONS.md #32, #46; DEFAME DECISIONS.md #54, #71, #93). None of them is "auto" (no pauses).
 * "verdict" covers an agreed verdict, NEI and a disagreement between the agent and the Reviewer.
 */
export type Choice = "search" | "verdict";
export const CHOICES: readonly Choice[] = ["search", "verdict"];

/** A mode as DEFAME and the database store it: "auto" or the choices in CHOICES order, e.g. "search,verdict". */
export type Mode = string;

export function modeOf(choices: readonly Choice[]): Mode {
  return CHOICES.filter((c) => choices.includes(c)).join(",") || "auto";
}

/** The choices of a stored mode. Older claims and settings may name choices that are gone (DEFAME
 * #93): "plan" (no pause any more), "disagreement" and "supervised" (now part of "verdict"). */
export function choicesOf(mode: Mode | null | undefined): Choice[] {
  const parts = (mode ?? "").split(",");
  if (parts.some((p) => p === "disagreement" || p === "supervised")) parts.push("verdict");
  return CHOICES.filter((c) => parts.includes(c));
}

// image: after the reverse image search, which runs after the text search's pause (#50)
export type PausePoint = "search" | "image" | "disagree" | "nei" | "verdict";

/** Fatabyyano's six labels (a human can only choose one of these). */
export type Label = "false" | "altered" | "misleading" | "missing_context" | "true" | "satire";
export const LABELS: readonly Label[] = [
  "false",
  "altered",
  "misleading",
  "missing_context",
  "true",
  "satire",
];
/** A verdict can also be NEI: no conclusion, a human decides. */
export type Verdict = Label | "nei";

/** DEFAME's label text ("missing context", "not enough information") -> the database code. */
export function verdictCode(value: unknown): Verdict | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const code = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return (LABELS as readonly string[]).includes(code) ? (code as Label) : "nei";
}

/** Health Claim or General Claim, chosen when a check starts (DECISIONS.md #34). */
export type ClaimType = "general" | "health";
export const CLAIM_TYPES: readonly ClaimType[] = ["general", "health"];

/** The tool switches in the + menu. Web search (with reverse image search) is always on.
 * "ocr" and "image_checks" are image checks for the fact-checker only (#33): they are shown
 * beside the claim and never given to the agent. */
export type ToolId =
  | "web_search"
  | "reverse_image"
  | "geolocation"
  | "manipulation"
  | "metadata"
  | "ocr"
  | "image_checks";
export const TOOLS: readonly ToolId[] = [
  "web_search",
  "reverse_image",
  "ocr",
  "geolocation",
  "image_checks",
  "manipulation",
  "metadata",
];
/** Tools that can be switched per claim; the others are part of web search. */
export const SWITCHABLE_TOOLS: readonly ToolId[] = [
  "ocr",
  "geolocation",
  "image_checks",
  "manipulation",
  "metadata",
];
/** Tools DEFAME's agent runs (the rest are image checks for the human). */
export const AGENT_TOOLS: readonly ToolId[] = ["manipulation", "metadata", "geolocation"];
/** Both claim types start with web search (with reverse image search) only; the fact-checker
 * switches on anything else (DECISIONS.md #49). */
export const DEFAULT_TOOLS: readonly ToolId[] = ["web_search", "reverse_image"];
/** The image checks (DEFAME /image-checks) each switch turns on. */
export const IMAGE_CHECKS_OF: Partial<Record<ToolId, string[]>> = {
  ocr: ["ocr"],
  image_checks: ["ai_detection", "community_forensics", "trufor"],
};

/** The image checks the user switched on; none means none run (DECISIONS.md #34). */
export function selectedImageChecks(tools: readonly string[]): string[] {
  return tools.flatMap((t) => IMAGE_CHECKS_OF[t as ToolId] ?? []);
}

/** The switched-on tools DEFAME's agent may use (never OCR or the image checks). */
export function agentTools(tools: readonly string[]): string[] {
  return tools.filter((t) => AGENT_TOOLS.includes(t as ToolId));
}

export type RunStatus = "queued" | "running" | "paused" | "done" | "failed" | "cancelled";
export type Phase = "planning" | "gathering_evidence" | "analysing" | "reviewing" | "finalizing";

/** The Reviewer's evaluation of a step (DEFAME's ReviewStatus). */
export type ReviewStatus = "approved" | "incomplete" | "misleading" | "flagged" | "not_reviewed";

/** A stored step (fact_check_steps): the plan, the analysis or the verdict. */
export interface StepSummary {
  summary?: string;
  reviewStatus?: ReviewStatus;
  reviewIssues?: string;
}

export interface Source {
  url: string;
  title?: string;
  publishedOn?: string;
  credibility?: number;
  stance?: "supports" | "refutes" | "neutral";
  snippetOnly: boolean;
  /** Image search found the claim image here, but the page couldn't be read */
  seenOnly: boolean;
  archivedUrl?: string;
  addedBy: "agent" | "reviewer";
  /** The site or organisation that published it (else its domain) */
  publisher?: string;
  /** The relevant passage DEFAME took from the page */
  passage?: string;
  /** The page's most relevant words, copied verbatim and checked to be on the page (#45) */
  quote?: string;
  /** The claim part this source was used for, and the Judge's finding for it (#34) */
  claimPart?: string;
  partFinding?: "supported" | "refuted" | "unverified";
}

/** An open pause: what DEFAME shows the human, and which answers it accepts. */
export interface Pause {
  id: string;
  point: PausePoint;
  context: Record<string, unknown>;
  allowed: Answer["action"][];
  askedAt: string;
}

/** A box on an image as fractions of its width and height: [x, y, width, height]. */
export type Box = [number, number, number, number];

/** The image to search with at the image pause (#50): the claim's own ("original") or a found one
 * (its URL), cropped and with chosen text boxes painted over. DEFAME edits it. */
export interface ImageChoice {
  base: string;
  crop?: Box;
  erase?: Box[];
  /** The photos to search one by one (#91); [] = the whole image */
  panels?: { box: Box; label?: string }[];
}

/** The human's answer to a pause (DEFAME defame/graph/human.py). */
/** A fact-checker's check of a Facebook/Instagram match (DEFAME #103). */
export type PhotoCheck = "same" | "not_same";

export interface Answer {
  action: "continue" | "feedback" | "label" | "comment" | "search" | "image";
  label?: Label;
  reason?: string;
  text?: string;
  /** Pause after the search only (#46): the searches to run (`replaces`: the search it rewords) */
  queries?: { text: string; replaces?: number }[];
  /** ... the numbers of the sources to keep, and of those never to show again for this claim */
  keep?: number[];
  block?: number[];
  /** ... whole sites never to show again for this claim, e.g. "jamhara.com" */
  block_sites?: string[];
  /** ... why a source was removed, by its number */
  reasons?: Record<string, string>;
  /** Image pause (DEFAME #103): the Facebook/Instagram matches the fact-checker opened, by number */
  photo_checks?: Record<string, PhotoCheck>;
  /** Image pause only (#50): search again with this image */
  image?: ImageChoice;
  /** Search pauses (#53): sites to block for every future claim, with the reason. The interface
   * saves them (table `blocked_sites`); they are not sent to DEFAME, which gets them in block_sites. */
  blockForever?: { site: string; reason: string }[];
  /** Changes the review mode for the rest of the claim. */
  mode?: Mode;
}

export interface HumanDecision {
  /** "research": the fact-checker's own verdict on a research-only check (#49) */
  point: PausePoint | "research";
  action?: Answer["action"];
  label?: Label;
  reason?: string;
  feedback?: string;
  answeredAt?: string;
}

export interface Endorsement {
  endorsed: boolean;
  rating?: number;
  comment?: string;
}

/** What DEFAME is doing right now (DEFAME defame/claim_steps.py; DECISIONS.md #35). */
export interface LiveStep {
  kind: string;
  detail?: string;
}

/** One row of the Judge's per-part table, saved with the claim for the report. */
export interface ClaimPart {
  part: string;
  core: boolean;
  finding: "supported" | "refuted" | "unverified";
  urls: string[];
}

/** The last geolocation result: country-level at best (DEFAME DECISIONS.md #57). */
export interface GeolocationResult {
  precision: "exact" | "approximate" | "inconclusive" | "unavailable";
  mostLikelyLocation?: string;
  topLocations: string[];
  /** The likeliest countries with their share (0–1); empty for older claims */
  places: { name: string; nameAr: string; share: number }[];
  /** Places to check on a map, best first (DEFAME #78, #80); empty for older claims */
  areas: PossiblePlace[];
}

export interface PossiblePlace {
  lat: number;
  lon: number;
  /** Of a landmark, or of a place suggested by clues in the photo */
  name?: string;
  /** The tools that suggest it: landmark, clues, geoclip, streetclip; empty for older claims */
  tools: string[];
  /** What in the photo points to it */
  clue?: string;
  clueAr?: string;
  /** Set when Google Maps knows the place */
  placeId?: string;
  /** The coordinates are the photo's own GPS data (DEFAME #82) */
  gps?: boolean;
}

export interface FactCheckRun {
  id: string;
  claim: { text: string; imageUrl?: string; sourceUrl?: string };
  mode: Mode;
  claimType: ClaimType;
  /** A health claim DEFAME flagged as high impact and escalated to a human (#34) */
  highImpact: boolean;
  highImpactReason?: string;
  currentStep?: LiveStep;
  claimParts: ClaimPart[];
  geolocation?: GeolocationResult;
  /** Older claims from the earlier screens may have one */
  confidence?: number;
  status: RunStatus;
  phase?: Phase;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  plan?: StepSummary;
  analysis?: StepSummary;
  verdictStep?: StepSummary;
  pause?: Pause;
  decisions: HumanDecision[];
  agentVerdict?: Verdict;
  reviewerVerdict?: Verdict;
  finalVerdict?: Verdict;
  /** agent = the Reviewer was off, so the agent's verdict is final (DECISIONS.md #30) */
  settledBy?: SettledBy;
  reviewerEnabled: boolean;
  /** No AI verdict: DEFAME only searched and summarised the sources (#49) */
  researchOnly: boolean;
  needsHumanReview: boolean;
  sources: Source[];
  /** recordPdfPath: the detailed report (every step, the Reviewer's checks, statistics), next to the article */
  report?: { markdownPath?: string; pdfPath?: string; recordPdfPath?: string };
  endorsement?: Endorsement;
  durationSeconds?: number;
  costUsd?: number;
  error?: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  status: RunStatus;
  finalVerdict?: Verdict;
  /** Paused with the pause button, so no decision is waiting (#50) */
  userPaused?: boolean;
  createdAt: string;
}

export type SettledBy = "agreement" | "agent" | "human" | "unresolved";

export interface StartInput {
  text: string;
  image?: File;
  mode: Mode;
  tools: ToolId[];
  model: string;
  /** When the claim was made or published (YYYY-MM-DD), if known. DEFAME then judges it as of
   * that date and leaves out sources published after it. */
  claimDate?: string;
  /** Run the AI Reviewer (on by default) */
  reviewer: boolean;
  /** Health Claim or General Claim (#34) */
  claimType: ClaimType;
  /** Only search and summarise the sources, without a verdict (#49) */
  researchOnly: boolean;
}

/** The pauses a check offers: a research-only check pauses only after the search (#49), for health
 * claims too (#51); a full health check has no pause after the search (#46). */
export function offersChoice(choice: Choice, claimType: ClaimType, researchOnly: boolean) {
  if (choice === "search") return claimType === "general" || researchOnly;
  return !researchOnly;
}

/** Where runs come from. The screens never talk to the backend directly. */
export interface FactCheckSource {
  /** The user's own sessions of one claim type (each type has its own history, #47). */
  subscribeSessions(
    claimType: ClaimType,
    callback: (sessions: SessionSummary[]) => void,
  ): () => void;
  subscribeRun(id: string, callback: (run: FactCheckRun | null) => void): () => void;
  start(input: StartInput): Promise<string>;
  answer(id: string, answer: Answer): Promise<void>;
  /** Stops a running check after its current step; `resume` continues it (#50). */
  pause(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  /** Deletes a claim and everything saved with it, for good (#50). */
  remove(id: string): Promise<void>;
  /** The fact-checker's own verdict on a finished research-only check */
  addVerdict(id: string, label: Label, reason: string): Promise<void>;
  /** Stops a queued, running or paused claim; it can't be continued. */
  stop(id: string): Promise<void>;
  /** Starts a failed or stopped claim again as a new claim with the same inputs; returns the new id. */
  restart(id: string): Promise<string>;
  endorse(id: string, endorsement: Endorsement): Promise<void>;
  /** A short-lived download link for a stored report file. */
  reportUrl(path: string): Promise<string>;
}

/** Models the user may pick; the picker only shows the choice once there are two or more. */
// GPT-5 mini was shut down by OpenAI on 2026-12-11 (DECISIONS.md #41)
export const MODELS: readonly { id: string; name: string }[] = [
  { id: "gpt_5_6_luna", name: "GPT-5.6 Luna" },
];
