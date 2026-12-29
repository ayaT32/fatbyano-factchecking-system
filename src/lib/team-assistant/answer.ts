/**
 * The team activity assistant (DECISIONS.md #64). The AI only turns the question into filters
 * (DEFAME DECISIONS.md #87); the counting here is plain code over the checks this account may read.
 */
import {
  addDays,
  differenceInCalendarDays,
  format,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { employeeId } from "@/lib/auth";
import type { ClaimRow } from "@/lib/session";
import { plain } from "@/lib/trending/countries";

export type TeamFilters = {
  understood: boolean;
  /** One list of likely spellings per person asked about */
  people: string[][];
  me: boolean;
  period: string;
  days: number | null;
  from: string | null;
  to: string | null;
  verdicts: string[];
  states: string[];
  claim_type: "health" | "general" | null;
  topics: string[];
  group: "person" | "verdict" | null;
};
export type Person = { id: string; full_name: string | null; email: string | null };
type Claim = ClaimRow & { claim_type?: string | null };

export type TeamAnswer =
  | { kind: "not_understood" }
  | { kind: "unknown_person"; name: string }
  | {
      kind: "result";
      people: Person[];
      from: string | null;
      to: string | null;
      claims: ClaimRow[];
      verdicts: [verdict: string, count: number][];
      byPerson: [person: Person | null, count: number][] | null;
    };

const STATES: Record<string, string[]> = {
  finished: ["done", "checked"],
  failed: ["failed"],
  cancelled: ["cancelled"],
};
const LEGACY: Record<string, string> = { unverifiable: "nei", partly_true: "misleading" };
export const isFinished = (claim: { status: string }) => STATES["finished"]!.includes(claim.status);
const verdictOf = (claim: ClaimRow) =>
  claim.verdict ? (LEGACY[claim.verdict] ?? claim.verdict) : null;

/** First and last day, on this computer's calendar. The week starts on Sunday. */
export function periodDays(f: TeamFilters, now = new Date()): [string | null, string | null] {
  const day = (d: Date) => format(d, "yyyy-MM-dd");
  const week = startOfWeek(now, { weekStartsOn: 0 });
  switch (f.period) {
    case "today":
      return [day(now), day(now)];
    case "yesterday":
      return [day(addDays(now, -1)), day(addDays(now, -1))];
    case "this_week":
      return [day(week), day(now)];
    case "last_week":
      return [day(addDays(week, -7)), day(addDays(week, -1))];
    case "this_month":
      return [day(startOfMonth(now)), day(now)];
    case "last_month":
      return [day(startOfMonth(subMonths(now, 1))), day(addDays(startOfMonth(now), -1))];
    case "last_days":
      return [day(addDays(now, 1 - (f.days ?? 1))), day(now)];
    case "range":
      return [f.from, f.to];
    default:
      return [null, null];
  }
}

/** How many letters differ (Levenshtein distance). */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length]!;
}

/** The people a name can mean: exact matches if there are any, else one letter off. */
export function findPeople(spellings: string[], profiles: Person[]): Person[] {
  const names = (p: Person) => (p.full_name ?? "").split(/\s+/).map(plain).filter(Boolean);
  const exactWords = (p: Person) => [
    ...names(p),
    ...[(p.email ?? "").split("@")[0]!, p.email ?? "", employeeId(p.id)].map(plain).filter(Boolean),
  ];
  const search = (words: (p: Person) => string[], same: (asked: string, word: string) => boolean) =>
    profiles.filter((p) =>
      spellings.some((name) => {
        const asked = name.split(/\s+/).map(plain).filter(Boolean);
        return asked.length > 0 && asked.every((a) => words(p).some((w) => same(a, w)));
      }),
    );
  const exact = search(exactWords, (a, w) => a === w);
  if (exact.length) return exact;
  // short names are too similar to each other to guess ("Ali" / "Aya")
  // and an ID or email with a mistake could be somebody else's
  return search(names, (a, w) => a.length >= 4 && w.length >= 4 && distance(a, w) <= 1);
}

export function answerQuestion(
  filters: TeamFilters,
  data: { claims: ClaimRow[]; profiles: Person[]; me: string | undefined },
  now = new Date(),
): TeamAnswer {
  if (!filters.understood) return { kind: "not_understood" };
  const people = new Map<string, Person>();
  for (const spellings of filters.people) {
    const found = findPeople(spellings, data.profiles);
    if (!found.length) return { kind: "unknown_person", name: spellings[0]! };
    found.forEach((p) => people.set(p.id, p));
  }
  if (filters.me && data.me)
    people.set(
      data.me,
      data.profiles.find((p) => p.id === data.me) ?? { id: data.me, full_name: null, email: null },
    );
  const [from, to] = periodDays(filters, now);
  const topics = filters.topics.map(plain).filter(Boolean);
  const claims = (data.claims as Claim[]).filter((claim) => {
    const day = format(new Date(claim.created_at), "yyyy-MM-dd");
    const verdict = verdictOf(claim);
    const state =
      Object.keys(STATES).find((s) => STATES[s]!.includes(claim.status)) ?? "unfinished";
    const text = plain(claim.claim_text);
    return (
      (!people.size || people.has(claim.user_id)) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      (!filters.verdicts.length || (!!verdict && filters.verdicts.includes(verdict))) &&
      (!filters.states.length || filters.states.includes(state)) &&
      (!filters.claim_type || (claim.claim_type ?? "general") === filters.claim_type) &&
      (!topics.length || topics.some((topic) => text.includes(topic)))
    );
  });
  const count = <K>(keys: K[]) => {
    const counts = new Map<K, number>();
    keys.forEach((key) => counts.set(key, (counts.get(key) ?? 0) + 1));
    return [...counts].sort((a, b) => b[1] - a[1]);
  };
  const byPerson =
    filters.group === "person" || people.size > 1
      ? count(claims.map((claim) => claim.user_id)).map(([id, n]): [Person | null, number] => [
          data.profiles.find((p) => p.id === id) ?? null,
          n,
        ])
      : null;
  return {
    kind: "result",
    people: [...people.values()],
    from,
    to,
    claims,
    verdicts: count(claims.map(verdictOf).filter((v): v is string => !!v)),
    byPerson,
  };
}

/** "28 Dec 2026", or the first and last day; null for all time. */
export function spanText(from: string | null, to: string | null, lang: "ar" | "en"): string | null {
  if (!from || !to) return null;
  const name = (day: string) =>
    new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${day}T12:00:00`));
  return differenceInCalendarDays(new Date(to), new Date(from)) === 0
    ? name(from)
    : `${name(from)} – ${name(to)}`;
}
