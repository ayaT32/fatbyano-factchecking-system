import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";
import { HELP_GUIDE, HELP_PAGES, helpPages } from "@/lib/help-chat/guide";
import { TOOL_NAMES } from "@/lib/factcheck/names";

const ask = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/help-chat/server.functions", () => ({ askHelp: ask }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useLocation: ({ select }: { select: (l: { pathname: string }) => string }) =>
    select({ pathname: "/check/1234-abcd" }),
}));
const { HelpChat } = await import("@/components/help-chat");

function Page() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button onClick={() => setOpen((o) => !o)}>toggle</button>
      <HelpChat open={open} onOpenChange={setOpen} />
    </>
  );
}
const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <Page />
      </I18nProvider>
    </QueryClientProvider>,
  );
function type(question: string) {
  fireEvent.change(screen.getByLabelText("سؤالك"), { target: { value: question } });
  fireEvent.click(screen.getByRole("button", { name: "إرسال" }));
}

beforeEach(() => {
  localStorage.clear();
  ask.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

// DECISIONS.md #67
describe("the help chatbot", () => {
  it("shows the answer with a button to the page, and sends the conversation", async () => {
    ask.mockResolvedValueOnce({ answer: "1. اضغط +\n2. أرفق صورة", pages: ["/check"] });
    show();
    expect(screen.getByRole("dialog", { name: "مساعدك كونان" }).textContent).toContain(
      "أنا كونان، بوت صغير",
    );
    type("كيف أفحص صورة؟");
    expect(await screen.findByText(/أرفق صورة/)).toBeTruthy();
    const link = screen.getByRole("link", { name: "فحص بالذكاء الاصطناعي" });
    expect(link.getAttribute("href")).toBe("/check");
    ask.mockResolvedValueOnce({ answer: "حتى 5 ميغابايت", pages: [] });
    type("وما حجمها؟");
    expect(await screen.findByText("حتى 5 ميغابايت")).toBeTruthy();
    expect(ask.mock.calls[1]![0].data).toEqual({
      question: "وما حجمها؟",
      history: [{ question: "كيف أفحص صورة؟", answer: "1. اضغط +\n2. أرفق صورة" }],
      language: "ar",
      page: "/check", // without the claim's id
    });
  });

  it("starts from an example, says when it fails, and keeps the conversation when closed", async () => {
    ask.mockRejectedValue(new Error("down"));
    show();
    fireEvent.click(screen.getByRole("button", { name: "كيف أحذف ادعاءً؟" }));
    expect((await screen.findByRole("alert")).textContent).toContain("تعذّر الوصول");
    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByText("كيف أحذف ادعاءً؟")).toBeTruthy();
  });
});

describe("the chatbot's guide", () => {
  it("offers only known pages that the person can open", () => {
    const pages = ["/check", "/team", "/dashboard", "/check", "https://x.example", "constructor"];
    expect(helpPages(pages, "manager")).toEqual(["/check", "/team"]);
    expect(helpPages(pages, "fact_checker")).toEqual(["/check", "/dashboard"]);
  });

  it("names every page and tool, and fits the server's limit", () => {
    for (const path of Object.keys(HELP_PAGES)) expect(HELP_GUIDE).toContain(path);
    for (const tool of Object.values(TOOL_NAMES)) expect(HELP_GUIDE).toContain(tool.ar);
    expect(HELP_GUIDE.length).toBeLessThan(30_000);
  });
});
