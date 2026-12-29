/**
 * The image checks of a claim (DECISIONS.md #33, #38): OCR, AI-image detection, provenance and TruFor,
 * written by DEFAME to `image_checks` and read here with the user's own session, so the same
 * access rule as the claim applies. They are supporting evidence for review, never a verdict.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Not in the generated Supabase types yet (regenerate them in Lovable)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from(table: string): any; storage: typeof supabase.storage };

export const CHECK_ORDER = [
  "ocr",
  "ai_detection",
  "community_forensics",
  "provenance",
  "trufor",
] as const;
export type CheckType = (typeof CHECK_ORDER)[number];
export type CheckStatus =
  | "running"
  | "completed"
  | "no_result"
  | "pending"
  | "inconclusive"
  | "unsupported"
  | "not_configured"
  | "failed";

export type ImageCheck = {
  id: string;
  check: CheckType;
  provider: string;
  status: CheckStatus;
  label: string | null;
  score: number | null;
  details: Record<string, unknown>;
  error: string | null;
  imageUrl?: string;
  editedText: string | null;
  editedAt: string | null;
  updatedAt: string;
};

type Row = Record<string, unknown>;

async function load(claimId: string): Promise<ImageCheck[]> {
  const { data, error } = await db.from("image_checks").select("*").eq("claim_id", claimId);
  if (error) throw error;
  // Older claims may have results of a removed check (ELA, DECISIONS.md #52): they are not shown
  const rows = ((data ?? []) as Row[]).filter((r) =>
    CHECK_ORDER.includes(r["check_type"] as CheckType),
  );
  const checks = await Promise.all(
    rows.map(async (r): Promise<ImageCheck> => {
      const path = typeof r["image_path"] === "string" ? (r["image_path"] as string) : null;
      const signed = path
        ? (await db.storage.from("image-checks").createSignedUrl(path, 3600)).data?.signedUrl
        : undefined;
      return {
        id: String(r["id"]),
        check: r["check_type"] as CheckType,
        provider: String(r["provider"] ?? ""),
        status: r["status"] as CheckStatus,
        label: (r["label"] as string | null) ?? null,
        score: typeof r["score"] === "number" ? (r["score"] as number) : null,
        details: (r["details"] as Record<string, unknown>) ?? {},
        error: (r["error"] as string | null) ?? null,
        ...(signed ? { imageUrl: signed } : {}),
        editedText: (r["edited_text"] as string | null) ?? null,
        editedAt: (r["edited_at"] as string | null) ?? null,
        updatedAt: String(r["updated_at"] ?? ""),
      };
    }),
  );
  return checks.sort((a, b) => CHECK_ORDER.indexOf(a.check) - CHECK_ORDER.indexOf(b.check));
}

/** The checks of one claim, kept up to date with Realtime while they run. */
export function useImageChecks(claimId: string | undefined) {
  const queryClient = useQueryClient();
  const key = ["image-checks", claimId];
  const query = useQuery({
    queryKey: key,
    enabled: !!claimId,
    queryFn: () => load(claimId!),
    // a fallback in case a live update is missed while something is still running
    refetchInterval: (q) =>
      (q.state.data ?? []).some((c) => c.status === "running" || c.status === "pending")
        ? 15000
        : false,
  });
  useEffect(() => {
    if (!claimId) return;
    const channel = supabase
      .channel(`image-checks-${claimId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "image_checks", filter: `claim_id=eq.${claimId}` },
        () => void queryClient.invalidateQueries({ queryKey: ["image-checks", claimId] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [claimId, queryClient]);
  return query;
}

/** Saves the fact-checker's correction of the OCR text (the original text is kept). */
export async function saveOcrText(checkId: string, text: string) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Not signed in.");
  const { error } = await db
    .from("image_checks")
    .update({ edited_text: text, edited_by: auth.user.id, edited_at: new Date().toISOString() })
    .eq("id", checkId);
  if (error) throw error;
}
