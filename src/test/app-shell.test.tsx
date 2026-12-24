import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { I18nProvider } from "@/lib/i18n";

vi.mock("@/lib/session", () => ({ useMe: () => ({ data: null }) }));

function renderAt(path: string) {
  const root = createRootRoute({ component: () => <AppShell>page</AppShell> });
  const routes = ["/check", "/check/$id", "/reports"].map((p) =>
    createRoute({ getParentRoute: () => root, path: p }),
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

// The menu's AI fact-check list and folding (DECISIONS.md #47)
describe("main menu", () => {
  it("opens the AI fact-check list with a general and a medical page", async () => {
    const router = renderAt("/reports");
    const button = await screen.findByRole("button", { name: "فحص بالذكاء الاصطناعي" });
    const list = () => document.getElementById("check-menu");
    expect(list()).toBeNull();
    fireEvent.click(button);
    const links = [...list()!.querySelectorAll("a")];
    expect(links.map((a) => a.textContent)).toEqual(["ادعاء عام", "ادعاء طبي"]);
    fireEvent.click(links[1]!);
    await vi.waitFor(() => expect(router.state.location.search).toEqual({ type: "health" }));
  });

  it("highlights only the page an opened session belongs to", async () => {
    renderAt("/check/abc?type=health");
    await screen.findByRole("button", { name: "فحص بالذكاء الاصطناعي" });
    const active = [...document.querySelectorAll('#check-menu a[data-status="active"]')];
    expect(active.map((a) => a.textContent)).toEqual(["ادعاء طبي"]);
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
