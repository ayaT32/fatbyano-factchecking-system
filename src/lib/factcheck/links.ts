import { CLAIM_TYPES, type ClaimType } from "./types";

/** General and medical claims have separate pages: /check?type=… (DECISIONS.md #47). */
export const checkLink = (type: ClaimType) => (id?: string) =>
  `${id ? `/check/${id}` : "/check"}?type=${type}`;

export function claimTypeParam(value: unknown): ClaimType | undefined {
  return CLAIM_TYPES.find((type) => type === value);
}
