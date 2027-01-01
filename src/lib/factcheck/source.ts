import { useEffect, useState } from "react";
import { SupabaseSource } from "./supabase-source";
import type { ClaimType, FactCheckRun, FactCheckSource, SessionSummary } from "./types";

let source: FactCheckSource | undefined;

/** The source the screens read from: the Supabase archive that DEFAME writes (DECISIONS.md #25). */
export function getSource(): FactCheckSource {
  source ??= new SupabaseSource();
  return source;
}

/** One claim type's history; `undefined` (type not known yet) loads nothing. */
export function useSessions(claimType: ClaimType | undefined) {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  useEffect(() => {
    setSessions(null);
    return claimType ? getSource().subscribeSessions(claimType, setSessions) : undefined;
  }, [claimType]);
  return sessions;
}

/** `undefined` while loading, `null` if the run doesn't exist (or can't be read). */
export function useRun(id: string | undefined) {
  const [run, setRun] = useState<FactCheckRun | null | undefined>(undefined);
  useEffect(() => {
    if (!id) {
      setRun(null);
      return;
    }
    setRun(undefined);
    return getSource().subscribeRun(id, setRun);
  }, [id]);
  return run;
}
