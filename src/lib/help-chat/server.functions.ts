/** Asks DEFAME's AI model a question about using the app (DECISIONS.md #67). Only the guide, the
 * conversation, the page's address and the person's role are sent: no claims and no names. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getDefameConfig } from "@/lib/ai/defame.server";
import { hasManagementRole } from "@/lib/auth";
import { HELP_GUIDE, helpPages, type HelpRole } from "./guide";

const questionSchema = z.object({
  question: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ question: z.string().max(500), answer: z.string().max(3000) }))
    .max(4),
  language: z.enum(["ar", "en"]),
  page: z.string().max(100),
});
const answerSchema = z.object({ answer: z.string().min(1), pages: z.array(z.string()) });
export type HelpAnswer = z.infer<typeof answerSchema>;

export const askHelp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => questionSchema.parse(d))
  .handler(async ({ data, context }): Promise<HelpAnswer> => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const role: HelpRole = hasManagementRole(roles) ? "manager" : "fact_checker";
    const { baseUrl, apiKey } = getDefameConfig();
    const response = await fetch(`${baseUrl}/assistant/help`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({ ...data, role, guide: HELP_GUIDE }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`The help chatbot answered HTTP ${response.status}.`);
    const { answer, pages } = answerSchema.parse(await response.json());
    return { answer, pages: helpPages(pages, role) };
  });
