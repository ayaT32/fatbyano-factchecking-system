/**
 * Managers can read everyone's checks (DECISIONS.md #65), but a private draft is its owner's work:
 * only the owner may answer its pauses, pause it or run its image checks.
 */
export function assertMayAct(
  claim: { user_id: string; is_published: boolean | null },
  userId: string,
): void {
  if (claim.user_id !== userId && claim.is_published !== true)
    throw new Error("This is a private draft: only the person who started it can do this.");
}
