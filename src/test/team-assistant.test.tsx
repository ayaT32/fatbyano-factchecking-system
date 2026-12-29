import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";
import type { ClaimRow } from "@/lib/session";
import {
  answerQuestion,
  findPeople,
  periodDays,
  type TeamFilters,
} from "@/lib/team-assistant/answer";

const understand = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/team-assistant/server.functions", () => ({ understandQuestion: understand }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, params }: { children: ReactNode; params: { id: string } }) => (
    <a href={`/history/${params.id}`}>{children}</a>
  ),
}));
const { TeamAssistant } = await import("@/components/team-assistant");

const NOW = new Date(2026, 11, 29, 12); // a Tuesday
const profiles = [
  { id: "11111111-a", full_name: "Eilaf Test", email: "one@example.com" },
  { id: "22222222-b", full_name: "آية تجربة", email: "aya@example.com" },
  { id: "33333333-c", full_name: "Ali Test", email: "three@example.com" },
];
const claim = (id: string, who: number, day: number, more: object = {}) =>
  ({
    id,
    user_id: profiles[who]!.id,
    claim_text: `Claim ${id}`,
    status: "done",
    verdict: "false",
    created_at: new Date(2026, 11, day, 10).toISOString(),
    ...more,
  }) as ClaimRow;
const claims = [
  claim("a", 0, 29),
  claim("b", 0, 27, { verdict: "misleading", claim_text: "خبر عن غزّة" }),
  claim("c", 0, 26),
  claim("d", 1, 28, { claim_type: "health" }),
  claim("e", 1, 20, { status: "failed", verdict: null }),
  claim("f", 1, 1, { status: "checked", verdict: "unverifiable" }),
];
const ask = (filters: Partial<TeamFilters>) => {
  const answer = answerQuestion(
    { ...none, ...filters },
    { claims, profiles, me: profiles[0]!.id },
    NOW,
  );
  return answer.kind === "result"
    ? { ...answer, ids: answer.claims.map((x) => x.id).join("") }
    : { ...answer, ids: null };
};
const none: TeamFilters = {
  understood: true,
  people: [],
  me: false,
  period: "all",
  days: null,
  from: null,
  to: null,
  verdicts: [],
  states: [],
  claim_type: null,
  topics: [],
  group: null,
};

describe("team activity assistant (DECISIONS.md #64)", () => {
  beforeEach(() => localStorage.setItem("meeno-lang", "en"));
  afterEach(() => {
    cleanup();
    localStorage.clear();
    understand.mockReset();
  });

  it("finds people by first name, misspelling, Arabic spelling or employee ID", () => {
    const ids = (...names: string[]) => findPeople(names, profiles).map((p) => p.id[0]);
    expect(ids("eylaf")).toEqual(["1"]);
    expect(ids("Aya", "ايه")).toEqual(["2"]);
    expect(ids("FTB-33333333")).toEqual(["3"]);
    expect(ids("FTB-33333334")).toEqual([]); // one digit off is somebody else
    expect(ids("test")).toEqual(["1", "3"]);
    expect(ids("Ari")).toEqual([]); // short names are not guessed
    expect(ids("Omar")).toEqual([]);
  });

  it("works out the days on the calendar, with the week from Sunday", () => {
    const days = (period: string, n: number | null = null) =>
      periodDays({ ...none, period, days: n }, NOW).map((d) => d?.slice(5));
    expect(days("this_week")).toEqual(["12-27", "12-29"]);
    expect(days("last_week")).toEqual(["12-20", "12-26"]);
    expect(days("last_month")).toEqual(["11-01", "11-30"]);
    expect(days("last_days", 7)).toEqual(["12-23", "12-29"]);
    expect(days("yesterday")).toEqual(["12-28", "12-28"]);
  });

  it("counts with the filters, and never falls back to every check", () => {
    expect(ask({ people: [["eylaf"]], period: "this_week" }).ids).toBe("ab");
    expect(ask({ me: true, verdicts: ["false"] }).ids).toBe("ac");
    expect(ask({ topics: ["غزة", "Gaza"] }).ids).toBe("b");
    expect(ask({ claim_type: "health" }).ids).toBe("d");
    expect(ask({ states: ["failed"] }).ids).toBe("e");
    expect(ask({ verdicts: ["nei"] }).ids).toBe("f");
    expect(ask({ people: [["Omar"]] })).toMatchObject({ kind: "unknown_person", name: "Omar" });
    expect(ask({ understood: false }).kind).toBe("not_understood");
    const most = ask({ group: "person", period: "this_week" });
    expect(most.kind === "result" && most.byPerson!.map(([p, n]) => [p!.id[0], n])).toEqual([
      ["1", 2],
      ["2", 1],
    ]);
  });

  it("answers in the chat with links, sends earlier questions, and reports a failure", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider>
          <TeamAssistant claims={claims} profiles={profiles} me={profiles[0]!.id} ready />
        </I18nProvider>
      </QueryClientProvider>,
    );
    const send = (text: string) => {
      fireEvent.change(screen.getByLabelText("Your question"), { target: { value: text } });
      fireEvent.click(screen.getByLabelText("Send"));
    };
    understand.mockResolvedValueOnce({ ...none, people: [["eylaf"]] });
    send("What did eylaf do?");
    await screen.findByText("Checks: 3");
    expect(screen.getByText("Claim a").closest("a")!.getAttribute("href")).toBe("/history/a");
    understand.mockRejectedValueOnce(new Error("offline"));
    send("and Aya?");
    await screen.findByText(/could not be reached/);
    expect(understand.mock.lastCall![0].data).toMatchObject({
      question: "and Aya?",
      earlier: ["What did eylaf do?"],
    });
    // only the questions leave the page, never the checks or names
    expect(JSON.stringify(understand.mock.calls)).not.toMatch(/Claim a|example\.com|Eilaf Test/);
  });
});
