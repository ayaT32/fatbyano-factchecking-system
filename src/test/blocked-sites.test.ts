import { describe, expect, it, vi } from "vitest";

// The blocked-sites page is for managers only (DECISIONS.md #56)
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
  Link: () => null,
  redirect: (x: unknown) => x,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/factcheck/server.functions", () => ({
  listBlockedSites: vi.fn(),
  unblockSite: vi.fn(),
}));

describe("the blocked-sites page", () => {
  it("lets only managers in", async () => {
    const { Route } = await import("@/routes/_authenticated/blocked-sites");
    const { requireAdmin } = await import("@/lib/route-auth");
    expect((Route as unknown as { options: { beforeLoad: unknown } }).options.beforeLoad).toBe(
      requireAdmin,
    );
  });
});
