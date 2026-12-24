import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { ClaimTypeChoice } from "@/components/factcheck/claim-type-choice";
import { I18nProvider } from "@/lib/i18n";

vi.mock("@/lib/session", () => ({ useMe: () => ({ data: null }) }));

function renderAt(path: string) {
  const root = createRootRoute({
    component: () => (
      <AppShell>
        <Outlet />
      </AppShell>
    ),
  });
  const routes = ["/check", "/check/$id", "/reports"].map((p) =>
    createRoute({
      getParentRoute: () => root,
      path: p,
      ...(p === "/check" ? { component: ClaimTypeChoice } : {}),
    }),
  );
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <RouterProvider router={router as never} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

// The AI fact-check's choice page and the menu's folding (DECISIONS.md #47, #48)
describe("main menu", () => {
  it("opens the choice page, which leads to a general and a health workspace", async () => {
    const router = renderAt("/reports");
    fireEvent.click((await screen.findAllByRole("link", { name: "فحص بالذكاء الاصطناعي" }))[0]!);
    const health = await screen.findByRole("link", { name: /^ادعاء صحي/ });
    expect(screen.getByRole("link", { name: /^ادعاء عام/ })).toBeTruthy();
    fireEvent.click(health);
    await vi.waitFor(() => expect(router.state.location.search).toEqual({ type: "health" }));
  });

  it("carries a claim passed in the URL on to the chosen workspace", async () => {
    const router = renderAt("/check?claim=abc");
    fireEvent.click(await screen.findByRole("link", { name: /^ادعاء عام/ }));
    await vi.waitFor(() =>
      expect(router.state.location.search).toEqual({ claim: "abc", type: "general" }),
    );
  });

  it("folds, remembers it, and opens again", async () => {
    renderAt("/check?type=general");
    fireEvent.click(await screen.findByRole("button", { name: "طي القائمة" }));
    expect(localStorage.getItem("fc-menu-folded")).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "فتح القائمة" }));
    expect(localStorage.getItem("fc-menu-folded")).toBe("0");
    expect(screen.queryByRole("button", { name: "فتح القائمة" })).toBeNull();
  });
});
