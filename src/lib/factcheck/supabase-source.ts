/**
 * The fact-check screens' data source: reads runs from the Supabase archive that DEFAME writes,
 * and listens with Realtime for changes to the claim and its pauses (DECISIONS.md #3, #23).
 * Starting a claim and answering a pause go through the app's server (server.functions.ts),
 * which calls DEFAME; the endorsement is the user's own row, written directly (its access rule
 * allows exactly that).
 */
import { supabase } from "@/integrations/supabase/client";
import {
  answerPause,
  deleteClaim,
  pauseFactCheck,
  restartFactCheck,
  startFactCheck,
  stopFactCheck,
} from "./server.functions";
import type {
  ClaimPart,
  ClaimType,
  GeolocationResult,
  LiveStep,
  Answer,
  Endorsement,
  FactCheckRun,
  FactCheckSource,
  HumanDecision,
  Label,
  Mode,
  Pause,
  PausePoint,
  Phase,
  ReviewStatus,
  RunStatus,
  SessionSummary,
  SettledBy,
  Source,
  StartInput,
  StepSummary,
  Verdict,
} from "./types";
import { verdictCode } from "./types";

// The archive's tables aren't in the generated Supabase types yet (regenerate them in Lovable)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as {
  from(table: string): any;
  rpc(name: string, args: object): any;
  storage: typeof supabase.storage;
};

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const num = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" && v ? Number(v) : undefined;

function step(rows: Row[], name: string): StepSummary | undefined {
  // The latest round of that step (an extra round replaces the first one's summary)
  const row = rows
    .filter((r) => r["step"] === name)
    .sort((a, b) => Number(b["round"]) - Number(a["round"]))[0];
  if (!row) return undefined;
  return {
    ...(str(row["summary"]) ? { summary: str(row["summary"])! } : {}),
    ...(str(row["review_status"]) ? { reviewStatus: row["review_status"] as ReviewStatus } : {}),
    ...(str(row["review_issues"]) ? { reviewIssues: str(row["review_issues"])! } : {}),
  };
}

function toPause(row: Row): Pause {
  const context = (row["context"] ?? {}) as Record<string, unknown>;
  const allowed = Array.isArray(context["allowed"])
    ? (context["allowed"] as Answer["action"][])
    : [];
  return {
    id: String(row["id"]),
    point: row["pause"] as PausePoint,
    context,
    allowed,
    askedAt: String(row["asked_at"]),
  };
}

function toDecision(row: Row): HumanDecision {
  const label = verdictCode(row["label"]);
  return {
    point: row["pause"] as HumanDecision["point"],
    ...(str(row["action"]) ? { action: row["action"] as Answer["action"] } : {}),
    ...(label && label !== "nei" ? { label } : {}),
    ...(str(row["reason"]) ? { reason: str(row["reason"])! } : {}),
    ...(str(row["feedback"]) ? { feedback: str(row["feedback"])! } : {}),
    ...(str(row["answered_at"]) ? { answeredAt: str(row["answered_at"])! } : {}),
  };
}

function liveStep(value: unknown): LiveStep | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Row;
  const kind = str(v["kind"]);
  if (!kind) return undefined;
  return { kind, ...(str(v["detail"]) ? { detail: str(v["detail"])! } : {}) };
}

const FINDINGS = ["supported", "refuted", "unverified"] as const;

export function claimParts(value: unknown): ClaimPart[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p: unknown) => {
    if (!p || typeof p !== "object") return [];
    const r = p as Row;
    const part = str(r["part"]);
    const finding = FINDINGS.find((f) => f === r["finding"]);
    if (!part || !finding) return [];
    const urls = Array.isArray(r["urls"]) ? (r["urls"] as unknown[]).map(String) : [];
    return [{ part, core: r["core"] === true, finding, urls }];
  });
}

export function geolocation(value: unknown): GeolocationResult | undefined {
  if (!value || typeof value !== "object") return undefined;
  const r = value as Row;
  const precision = (["exact", "approximate", "inconclusive", "unavailable"] as const).find(
    (p) => p === r["precision"],
  );
  if (!precision) return undefined;
  return {
    precision,
    ...(str(r["most_likely_location"])
      ? { mostLikelyLocation: str(r["most_likely_location"])! }
      : {}),
    topLocations: Array.isArray(r["top_locations"])
      ? (r["top_locations"] as unknown[]).map(String)
      : [],
    places: Array.isArray(r["places"])
      ? (r["places"] as Row[]).flatMap((p) => {
          const name = str(p["name"]);
          const share = num(p["share"]);
          return name && share !== undefined
            ? [{ name, nameAr: str(p["name_ar"]) ?? name, share }]
            : [];
        })
      : [],
    areas: Array.isArray(r["areas"])
      ? (r["areas"] as Row[]).flatMap((a) => {
          const lat = num(a["lat"]);
          const lon = num(a["lon"]);
          const name = str(a["name"]);
          return lat !== undefined && lon !== undefined
            ? [
                {
                  lat,
                  lon,
                  tools: Array.isArray(a["tools"]) ? (a["tools"] as unknown[]).map(String) : [],
                  ...(name ? { name } : {}),
                  ...(str(a["clue"]) ? { clue: str(a["clue"])! } : {}),
                  ...(str(a["clue_ar"]) ? { clueAr: str(a["clue_ar"])! } : {}),
                  ...(a["gps"] === true ? { gps: true } : {}),
                  ...(str(a["place_id"]) ? { placeId: str(a["place_id"])! } : {}),
                },
              ]
            : [];
        })
      : [],
  };
}

function toSource(row: Row): Source {
  const stance = str(row["stance"]) as Source["stance"];
  const credibility = num(row["credibility"]);
  return {
    url: String(row["url"]),
    ...(str(row["title"]) ? { title: str(row["title"])! } : {}),
    ...(str(row["published_on"]) ? { publishedOn: str(row["published_on"])! } : {}),
    ...(credibility !== undefined ? { credibility } : {}),
    ...(stance ? { stance } : {}),
    snippetOnly: Boolean(row["snippet_only"]),
    seenOnly: Boolean(row["seen_only"]),
    ...(str(row["archived_url"]) ? { archivedUrl: str(row["archived_url"])! } : {}),
    addedBy: row["added_by"] === "reviewer" ? "reviewer" : "agent",
    ...(str(row["publisher"]) ? { publisher: str(row["publisher"])! } : {}),
    ...(str(row["passage"]) ? { passage: str(row["passage"])! } : {}),
    ...(str(row["quote"]) ? { quote: str(row["quote"])! } : {}),
    ...(str(row["claim_part"]) ? { claimPart: str(row["claim_part"])! } : {}),
    ...(["supported", "refuted", "unverified"].includes(String(row["part_finding"]))
      ? { partFinding: row["part_finding"] as NonNullable<Source["partFinding"]> }
      : {}),
  };
}

async function loadRun(id: string): Promise<FactCheckRun | null> {
  const { data: claim, error } = await db.from("claims").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!claim) return null;
  const c = claim as Row;
  const uid = (await supabase.auth.getUser()).data.user?.id ?? "";
  const [steps, decisions, sources, reports, feedback] = await Promise.all([
    db.from("fact_check_steps").select("*").eq("claim_id", id),
    db.from("human_decisions").select("*").eq("claim_id", id).order("asked_at"),
    db.from("evidence_sources").select("*").eq("claim_id", id).order("created_at"),
    db
      .from("reports")
      // "*", not a column list: before migration 20270101100000_record_pdf.sql there is no
      // record_pdf_path, and naming it would hide the other downloads too
      .select("*")
      .eq("claim_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
    // The user's own endorsement (managers can read everyone's)
    db
      .from("report_feedback")
      .select("endorsed,rating,comment")
      .eq("claim_id", id)
      .eq("user_id", uid)
      .maybeSingle(),
  ]);
  const stepRows = (steps.data ?? []) as Row[];
  const decisionRows = (decisions.data ?? []) as Row[];
  const open = decisionRows.find((d) => !d["answered_at"]);
  const report = ((reports.data ?? []) as Row[])[0];
  const imagePath = str(c["image_path"]);
  const imageUrl = imagePath
    ? (await db.storage.from("claim-images").createSignedUrl(imagePath, 3600)).data?.signedUrl
    : undefined;
  const agent = verdictCode(c["agent_verdict"]);
  const reviewer = verdictCode(c["reviewer_verdict"]);
  const final: Verdict | undefined = c["status"] === "done" ? verdictCode(c["verdict"]) : undefined;
  const fb = feedback.data as Row | null;
  const plan = step(stepRows, "plan");
  const analysis = step(stepRows, "analysis");
  const verdictStep = step(stepRows, "verdict");
  return {
    id,
    claim: {
      text: c["claim_text"] === "(image)" ? "" : String(c["claim_text"] ?? ""),
      ...(imageUrl ? { imageUrl } : {}),
      ...(str(c["source_url"]) ? { sourceUrl: str(c["source_url"])! } : {}),
    },
    mode: (str(c["mode"]) ?? "auto") as Mode,
    claimType: c["claim_type"] === "health" ? "health" : "general", // older claims are general
    highImpact: Boolean(c["high_impact"]),
    ...(str(c["high_impact_reason"]) ? { highImpactReason: str(c["high_impact_reason"])! } : {}),
    ...(liveStep(c["current_step"]) ? { currentStep: liveStep(c["current_step"])! } : {}),
    claimParts: claimParts(c["claim_parts"]),
    ...(geolocation(c["geolocation"]) ? { geolocation: geolocation(c["geolocation"])! } : {}),
    ...(num(c["confidence"]) !== undefined ? { confidence: num(c["confidence"])! } : {}),
    status: normalizeStatus(c["status"]),
    ...(str(c["phase"]) ? { phase: c["phase"] as Phase } : {}),
    createdAt: String(c["created_at"]),
    ...(str(c["started_at"]) ? { startedAt: str(c["started_at"])! } : {}),
    ...(str(c["finished_at"]) ? { finishedAt: str(c["finished_at"])! } : {}),
    ...(plan ? { plan } : {}),
    ...(analysis ? { analysis } : {}),
    ...(verdictStep ? { verdictStep } : {}),
    ...(open ? { pause: toPause(open) } : {}),
    decisions: decisionRows.filter((d) => d["answered_at"]).map(toDecision),
    ...(agent ? { agentVerdict: agent } : {}),
    ...(reviewer ? { reviewerVerdict: reviewer } : {}),
    ...(final ? { finalVerdict: final } : {}),
    ...(str(c["settled_by"]) ? { settledBy: c["settled_by"] as SettledBy } : {}),
    reviewerEnabled: c["reviewer_enabled"] !== false, // claims from before the switch had it on
    researchOnly: c["research_only"] === true,
    needsHumanReview: Boolean(c["needs_human_review"]),
    sources: ((sources.data ?? []) as Row[]).map(toSource),
    ...(report
      ? {
          report: {
            ...(str(report["markdown_path"])
              ? { markdownPath: str(report["markdown_path"])! }
              : {}),
            ...(str(report["pdf_path"]) ? { pdfPath: str(report["pdf_path"])! } : {}),
            ...(str(report["record_pdf_path"])
              ? { recordPdfPath: str(report["record_pdf_path"])! }
              : {}),
          },
        }
      : {}),
    ...(fb
      ? {
          endorsement: {
            endorsed: Boolean(fb["endorsed"]),
            ...(num(fb["rating"]) !== undefined ? { rating: num(fb["rating"])! } : {}),
            ...(str(fb["comment"]) ? { comment: str(fb["comment"])! } : {}),
          },
        }
      : {}),
    ...(num(c["duration_seconds"]) !== undefined
      ? { durationSeconds: num(c["duration_seconds"])! }
      : {}),
    ...(num(c["cost_usd"]) !== undefined ? { costUsd: num(c["cost_usd"])! } : {}),
    ...(str(c["error"]) ? { error: str(c["error"])! } : {}),
  };
}

function normalizeStatus(value: unknown): RunStatus {
  // Older rows from Aya's earlier screens say "pending" or "checked"
  if (value === "checked") return "done";
  if (value === "pending") return "queued";
  return (["queued", "running", "paused", "done", "failed", "cancelled"] as const).includes(
    value as RunStatus,
  )
    ? (value as RunStatus)
    : "queued";
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in to continue.");
  return data.user.id;
}

export class SupabaseSource implements FactCheckSource {
  /** Reloads the open histories: Realtime can't report deletions for one user's rows only. */
  private sessionReloads = new Set<() => void>();

  subscribeSessions(claimType: ClaimType, callback: (sessions: SessionSummary[]) => void) {
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const load = async () => {
      const uid = await currentUserId().catch(() => undefined);
      if (!uid || stopped) return;
      const { data } = await db
        .from("claims")
        .select("id,claim_text,status,verdict,created_at,current_step")
        .eq("user_id", uid) // only the user's own sessions in the sidebar (managers can read more)
        .eq("claim_type", claimType)
        .order("created_at", { ascending: false })
        .limit(50);
      if (stopped) return;
      callback(
        ((data ?? []) as Row[]).map((r) => {
          const status = normalizeStatus(r["status"]);
          const verdict = status === "done" ? verdictCode(r["verdict"]) : undefined;
          return {
            id: String(r["id"]),
            title: String(r["claim_text"] ?? "").slice(0, 80),
            status,
            ...(verdict ? { finalVerdict: verdict } : {}),
            ...(status === "paused" && liveStep(r["current_step"])?.kind === "user_paused"
              ? { userPaused: true }
              : {}),
            createdAt: String(r["created_at"]),
          };
        }),
      );
      // A name of its own: reopening the page before the old channel is gone would reuse it
      channel ??= supabase
        .channel(`sessions-${claimType}-${uid}-${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "claims", filter: `user_id=eq.${uid}` },
          () => void load(),
        )
        .subscribe();
    };
    const reload = () => void load();
    this.sessionReloads.add(reload);
    reload();
    return () => {
      stopped = true;
      this.sessionReloads.delete(reload);
      if (channel) void supabase.removeChannel(channel);
    };
  }

  subscribeRun(id: string, callback: (run: FactCheckRun | null) => void) {
    let stopped = false;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      loadRun(id)
        .then((run) => !stopped && callback(run))
        .catch(() => !stopped && callback(null));
    // Several rows change at the end of a run; reload once they've all arrived
    const reload = () => {
      clearTimeout(pending);
      pending = setTimeout(load, 300);
    };
    void load();
    const channel = supabase
      .channel(`run-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "claims", filter: `id=eq.${id}` },
        reload,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "human_decisions", filter: `claim_id=eq.${id}` },
        reload,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fact_check_steps", filter: `claim_id=eq.${id}` },
        reload,
      )
      .subscribe();
    return () => {
      stopped = true;
      clearTimeout(pending);
      void supabase.removeChannel(channel);
    };
  }

  async start(input: StartInput) {
    let imagePath: string | undefined;
    if (input.image) {
      const uid = await currentUserId();
      const ext =
        input.image.name
          .split(".")
          .pop()
          ?.toLowerCase()
          .replace(/[^a-z0-9]/g, "") || "png";
      imagePath = `${uid}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from("claim-images")
        .upload(imagePath, input.image, { contentType: input.image.type });
      if (error) throw new Error(error.message);
    }
    const { id } = await startFactCheck({
      data: {
        text: input.text,
        mode: input.mode,
        tools: input.tools,
        model: input.model,
        reviewer: input.reviewer,
        claimType: input.claimType,
        researchOnly: input.researchOnly,
        ...(imagePath ? { imagePath } : {}),
        ...(input.claimDate ? { claimDate: input.claimDate } : {}),
      },
    });
    return id;
  }

  async addVerdict(id: string, label: Label, reason: string) {
    const { error } = await db.rpc("add_research_verdict", {
      _claim_id: id,
      _label: label,
      _reason: reason,
    });
    if (error) throw new Error(error.message);
  }

  async stop(id: string) {
    await stopFactCheck({ data: { claimId: id } });
  }

  async restart(id: string) {
    const { id: newId } = await restartFactCheck({ data: { claimId: id } });
    return newId;
  }

  async answer(id: string, answer: Answer) {
    await answerPause({ data: { claimId: id, answer } });
  }

  async pause(id: string) {
    await pauseFactCheck({ data: { claimId: id } });
  }

  async resume(id: string) {
    await answerPause({ data: { claimId: id, answer: { action: "continue" } } });
  }

  async remove(id: string) {
    await deleteClaim({ data: { claimId: id } });
    this.sessionReloads.forEach((reload) => reload());
  }

  async endorse(id: string, endorsement: Endorsement) {
    const uid = await currentUserId();
    const { error } = await db.from("report_feedback").upsert(
      {
        claim_id: id,
        user_id: uid,
        endorsed: endorsement.endorsed,
        rating: endorsement.rating ?? null,
        comment: endorsement.comment ?? null,
      },
      { onConflict: "claim_id,user_id" },
    );
    if (error) throw new Error(error.message);
  }

  async reportUrl(path: string) {
    const { data, error } = await db.storage.from("reports").createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message ?? "The report could not be opened.");
    return data.signedUrl;
  }
}
