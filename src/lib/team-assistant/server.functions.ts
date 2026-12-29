/**
 * Asks DEFAME's AI model to turn a manager's question into filters (DECISIONS.md #64). Only the
 * question's text and the previous questions are sent: no checks and no staff list.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getDefameConfig } from "@/lib/ai/defame.server";
import { hasManagementRole } from "@/lib/auth";
import type { TeamFilters } from "./answer";

const questionSchema = z.object({
  question: z.string().trim().min(1).max(500),
  earlier: z.array(z.string().max(500)).max(3),
  today: z.string().date(),
});

export const understandQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => questionSchema.parse(d))
  .handler(async ({ data, context }): Promise<TeamFilters> => {
    const { data: roles, error } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (error || !hasManagementRole(roles)) throw new Error("Only managers can use the assistant.");
    const { baseUrl, apiKey } = getDefameConfig();
    const response = await fetch(`${baseUrl}/assistant/understand`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`The assistant answered HTTP ${response.status}.`);
    return (await response.json()) as TeamFilters;
  });
