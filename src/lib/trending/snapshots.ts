/** Reads one Trending Topics snapshot with the user's own session, polling while it is running. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TrendSnapshot } from "@/lib/trending/types";

// Not in the generated Supabase types yet (regenerate them in Lovable)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from(table: string): any };

async function load(id: string): Promise<TrendSnapshot> {
  const { data, error } = await db.from("trend_snapshots").select("*").eq("id", id).single();
  if (error) throw error;
  return data as TrendSnapshot;
}

export function useTrendSnapshot(id: string | null) {
  return useQuery({
    queryKey: ["trend-snapshot", id],
    queryFn: () => load(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.status === "running" ? 3000 : false),
  });
}
