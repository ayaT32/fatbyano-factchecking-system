/**
 * Server functions for the fact-check screen (DECISIONS.md #25). They run on the app's server
 * with the signed-in user's Supabase session, and are the only code that calls DEFAME, with the
 * secret DEFAME_API_KEY:
 *   startFactCheck: creates the claim row as the user, then asks DEFAME to start it;
 *   answerPause:    sends the human's answer at a pause to DEFAME;
 *   pauseFactCheck / deleteClaim: the user's pause button, and deleting a claim (DECISIONS.md #50);
 *   runImageChecks / refreshImageChecks: start (or restart) the image checks of a claim's image,
 *                   or ask again about a pending AI-detection result (DECISIONS.md #33).
 * DEFAME writes its progress and results to Supabase; the screen reads them from there.
 */
import { assertMayAct } from "@/lib/factcheck/access";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getDefameConfig } from "@/lib/ai/defame.server";
import {
  CHOICES,
  MODELS,
  agentTools,
  choicesOf,
  modeOf,
  selectedImageChecks,
} from "@/lib/factcheck/types";

// "auto" or a combination of the three choices, stored in one fixed order (DECISIONS.md #32)
const modeSchema = z
  .string()
  .refine(
    (v) =>
      v === "auto" || v.split(",").every((part) => (CHOICES as readonly string[]).includes(part)),
    "Unknown review mode.",
  )
  .transform((v) => modeOf(choicesOf(v)));
const labelSchema = z.enum(["false", "altered", "misleading", "missing_context", "true", "satire"]);

/** Calls one of DEFAME's /claims endpoints; DEFAME's error text is passed on to the screen. */
async function callDefame(path: string, body: unknown) {
  const { baseUrl, apiKey } = getDefameConfig();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("The fact-checking service can't be reached. Is DEFAME running?");
  }
  if (!response.ok) {
    const detail = await response
      .json()
      .then((b: { detail?: unknown }) => (typeof b.detail === "string" ? b.detail : ""))
      .catch(() => "");
    throw new Error(detail || `The fact-checking service answered HTTP ${response.status}.`);
  }
}

export const startFactCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        text: z.string().max(10000),
        imagePath: z.string().max(500).optional(),
        mode: modeSchema,
        tools: z.array(z.string().max(40)).max(10),
        model: z.string().max(60),
        claimDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          // a day's slack so "today" in a time zone ahead of UTC still passes
          .refine(
            (v) =>
              !Number.isNaN(Date.parse(v)) &&
              v <= new Date(Date.now() + 864e5).toISOString().slice(0, 10),
            "The claim date can't be in the future.",
          )
          .optional(),
        reviewer: z.boolean().default(true),
        claimType: z.enum(["general", "health"]).default("general"),
      })
      .refine((v) => v.text.trim() || v.imagePath, "A claim needs text or an image.")
      .parse(d),
  )
  .handler(async ({ data, context }) =>
    createAndStart(context.supabase as unknown as UntypedClient, context.userId, data),
  );

type StartData = {
  text: string;
  imagePath?: string | undefined;
  mode: string;
  tools: string[];
  model: string;
  claimDate?: string | undefined;
  reviewer: boolean;
  claimType: "general" | "health";
};

/** Saves a new claim and asks DEFAME to check it (and to run the image checks the user chose). */
async function createAndStart(db: UntypedClient, userId: string, data: StartData) {
  {
    // The image must be in the user's own folder (the storage rules allow nothing else)
    if (data.imagePath && !data.imagePath.startsWith(`${userId}/`)) {
      throw new Error("The image must be uploaded to your own folder.");
    }
    const { data: row, error } = await db
      .from("claims")
      .insert({
        user_id: userId,
        claim_text: data.text.trim() || "(image)",
        image_path: data.imagePath ?? null,
        mode: data.mode,
        tools: data.tools,
        model: data.model,
        reviewer_enabled: data.reviewer,
        claim_type: data.claimType,
        status: "queued",
      })
      .select("id")
      .single();
    if (error || !row) throw new Error(error?.message ?? "The claim could not be saved.");
    const id = (row as { id: string }).id;
    try {
      await callDefame("/claims/start", {
        claim_id: id,
        mode: data.mode,
        tools: agentTools(data.tools),
        model: data.model,
        ...(data.claimDate ? { date: data.claimDate } : {}),
        reviewer: data.reviewer,
        claim_type: data.claimType,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await db.from("claims").update({ status: "failed", error: message }).eq("id", id);
      throw e;
    }
    // The image checks run beside the fact-check and never change its verdict; if they can't
    // start, the fact-check goes on and the screen offers "Run image checks" again
    const checks = selectedImageChecks(data.tools);
    if (data.imagePath && checks.length) {
      await callDefame("/image-checks/start", { claim_id: id, checks }).catch((e: unknown) =>
        console.warn("Image checks could not start:", e instanceof Error ? e.message : e),
      );
    }
    return { id };
  }
}

/**
 * Starts a failed claim again as a new claim with the same text, image and settings, e.g. one
 * DEFAME was restarted under (DEFAME DECISIONS.md #61). The claim date isn't stored, so it is
 * not carried over. Only the claim's owner can do this: the image is in their folder.
 */
export const restartFactCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as UntypedClient;
    const { data: row } = await db
      .from("claims")
      .select("user_id,status,claim_text,image_path,mode,tools,model,reviewer_enabled,claim_type")
      .eq("id", data.claimId)
      .maybeSingle();
    if (!row) throw new Error("This claim wasn't found.");
    const claim = row as {
      user_id: string;
      status: string;
      claim_text: string;
      image_path: string | null;
      mode: string;
      tools: string[] | null;
      model: string | null;
      reviewer_enabled: boolean | null;
      claim_type: string | null;
    };
    if (claim.user_id !== context.userId)
      throw new Error("Only the person who submitted this claim can start it again.");
    if (claim.status !== "failed") throw new Error("Only a failed check can be started again.");
    return createAndStart(db, context.userId, {
      text: claim.image_path && claim.claim_text === "(image)" ? "" : claim.claim_text,
      ...(claim.image_path ? { imagePath: claim.image_path } : {}),
      mode: modeSchema.safeParse(claim.mode).data ?? "auto",
      tools: claim.tools ?? [],
      // A model that's no longer offered (e.g. the retired GPT-5 mini) becomes today's default
      model: MODELS.some((m) => m.id === claim.model) ? claim.model! : MODELS[0]!.id,
      reviewer: claim.reviewer_enabled ?? true,
      claimType: claim.claim_type === "health" ? "health" : "general",
    });
  });

/** A claim the user may act on: their own, or a published one they can read (DECISIONS.md #65). */
async function assertActable(db: UntypedClient, claimId: string, userId: string) {
  const { data: row } = await db
    .from("claims")
    .select("user_id,is_published")
    .eq("id", claimId)
    .maybeSingle();
  if (!row) throw new Error("This claim wasn't found.");
  assertMayAct(row as { user_id: string; is_published: boolean | null }, userId);
}

/** A claim with an image that the user can read (their own access rules decide). */
async function readableImageClaim(db: UntypedClient, claimId: string) {
  const { data: row } = await db
    .from("claims")
    .select("id,image_path,tools")
    .eq("id", claimId)
    .maybeSingle();
  if (!row) throw new Error("This claim wasn't found.");
  const claim = row as { image_path: string | null; tools: string[] | null };
  if (!claim.image_path) throw new Error("This claim has no image.");
  return claim;
}

export const runImageChecks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as UntypedClient;
    await assertActable(db, data.claimId, context.userId);
    const claim = await readableImageClaim(db, data.claimId);
    // Asked for by hand: the checks chosen at the start, or all of them if none were
    const checks = selectedImageChecks(claim.tools ?? []);
    await callDefame("/image-checks/start", {
      claim_id: data.claimId,
      ...(checks.length ? { checks } : {}),
    });
    return { ok: true };
  });

export const refreshImageChecks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await readableImageClaim(context.supabase as unknown as UntypedClient, data.claimId);
    await callDefame(`/image-checks/${data.claimId}/refresh`, {});
    return { ok: true };
  });

export const answerPause = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        claimId: z.string().uuid(),
        answer: z.object({
          action: z.enum(["continue", "feedback", "label", "comment"]),
          label: labelSchema.optional(),
          reason: z.string().max(2000).optional(),
          text: z.string().max(4000).optional(),
          mode: modeSchema.optional(),
        }),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertActable(context.supabase as unknown as UntypedClient, data.claimId, context.userId);
    const { label, ...rest } = data.answer;
    await callDefame(`/claims/${data.claimId}/resume`, {
      ...rest,
      // DEFAME takes the label as its text ("missing context")
      ...(label ? { label: label.replace("_", " ") } : {}),
      decided_by: context.userId,
    });
    return { ok: true };
  });

export const pauseFactCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertActable(context.supabase as unknown as UntypedClient, data.claimId, context.userId);
    await callDefame(`/claims/${data.claimId}/pause`, {});
    return { ok: true };
  });

/** Deletes a claim for good. DEFAME does it: it stops a running check and can delete the files,
 * which users have no right to delete themselves. Only the claim's owner may. */
export const deleteClaim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as UntypedClient;
    const { data: row } = await db
      .from("claims")
      .select("user_id")
      .eq("id", data.claimId)
      .maybeSingle();
    if (!row) throw new Error("This claim wasn't found.");
    if ((row as { user_id: string }).user_id !== context.userId)
      throw new Error("Only the person who submitted this claim can delete it.");
    await callDefame(`/claims/${data.claimId}/delete`, {});
    return { ok: true };
  });

/** The archive's tables aren't in the generated Supabase types yet (regenerate them in Lovable). */
type UntypedClient = {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
};
