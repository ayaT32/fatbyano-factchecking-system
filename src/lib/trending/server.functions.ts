/**
 * Trending Topics (DECISIONS.md #46): asks DEFAME for a snapshot of topics getting more attention in
 * news feeds and Google's daily trends (#62), or in GDELT's monitored news. DEFAME reuses a recent snapshot for the same filters (its cache) or starts
 * a refresh in the background; the screen then reads the snapshot row from Supabase.
 * Attention only: nothing here classifies a claim or says whether anything is true.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getDefameConfig } from "@/lib/ai/defame.server";
import { COUNTRY_CODES } from "@/lib/trending/countries";
import { LANGUAGE_CODES, TREND_SOURCES, WINDOWS } from "@/lib/trending/types";

const refreshSchema = z
  .object({
    source: z.enum(TREND_SOURCES),
    window: z.enum(WINDOWS),
    start: z.string().datetime().optional(),
    end: z.string().datetime().optional(),
    country: z.enum(COUNTRY_CODES).optional(),
    language: z.enum(LANGUAGE_CODES).optional(),
    force: z.boolean().optional(),
  })
  .refine(
    (d) => d.window !== "custom" || (d.start && d.end),
    "A custom range needs a start and an end.",
  );

export const refreshTrends = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => refreshSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { baseUrl, apiKey } = getDefameConfig();
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/trends/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": apiKey },
        body: JSON.stringify({ ...data, requested_by: context.userId }),
      });
    } catch {
      throw new Error("The trends service can't be reached. Is DEFAME running?");
    }
    const body = (await response.json().catch(() => ({}))) as {
      snapshot_id?: string;
      state?: string;
      previous_id?: string | null;
      detail?: unknown;
    };
    if (!response.ok || !body.snapshot_id) {
      throw new Error(
        typeof body.detail === "string"
          ? body.detail
          : `The trends service answered HTTP ${response.status}.`,
      );
    }
    return {
      snapshotId: body.snapshot_id,
      state: body.state ?? "started",
      previousId: body.previous_id ?? null,
    };
  });
