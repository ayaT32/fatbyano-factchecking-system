import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteClaim } from "@/components/factcheck/delete-claim";
import { RunPause } from "@/components/factcheck/run-pause";
import { I18nProvider } from "@/lib/i18n";
import type { FactCheckRun } from "@/lib/factcheck/types";

const remove = vi.fn();
let failure: Error | undefined;
vi.mock("@/lib/factcheck/source", () => ({
  getSource: () => ({
    remove: async (id: string) => {
      remove(id);
      if (failure) throw failure;
    },
  }),
}));

const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>{ui}</I18nProvider>
    </QueryClientProvider>,
  );
const run = (over: Partial<FactCheckRun>) => ({ status: "running", ...over }) as FactCheckRun;
const nothing = async () => {};

beforeEach(() => {
  remove.mockReset();
  failure = undefined;
});
afterEach(cleanup);

// The pause button and deleting a claim (DECISIONS.md #50)
describe("the pause button", () => {
  it("pauses a running check once, and says it is stopping", async () => {
    const onPause = vi.fn(nothing);
    show(<RunPause run={run({})} onPause={onPause} onResume={nothing} />);
    fireEvent.click(screen.getByRole("button", { name: "إيقاف مؤقت" }));
    const button = await screen.findByRole("button", { name: /يتوقف بعد/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(onPause).toHaveBeenCalledOnce();
  });

  it("offers to resume a check the user paused", () => {
    const onResume = vi.fn(nothing);
    show(<RunPause run={run({ status: "paused" })} onPause={nothing} onResume={onResume} />);
    fireEvent.click(screen.getByRole("button", { name: "متابعة الفحص" }));
    expect(onResume).toHaveBeenCalledOnce();
  });

  it("shows the error and can be pressed again if pausing fails", async () => {
    const onPause = () => Promise.reject(new Error("DEFAME is off"));
    show(<RunPause run={run({})} onPause={onPause} onResume={nothing} />);
    fireEvent.click(screen.getByRole("button", { name: "إيقاف مؤقت" }));
    expect((await screen.findByRole("alert")).textContent).toBe("DEFAME is off");
    expect(screen.getByRole("button", { name: "إيقاف مؤقت" })).toBeTruthy();
  });

  it("is hidden when a decision is waiting or the check is finished", () => {
    const pause = { id: "1" } as NonNullable<FactCheckRun["pause"]>;
    show(<RunPause run={run({ status: "paused", pause })} onPause={nothing} onResume={nothing} />);
    show(<RunPause run={run({ status: "done" })} onPause={nothing} onResume={nothing} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("deleting a claim", () => {
  it("asks first, then deletes", async () => {
    const onDeleted = vi.fn();
    show(<DeleteClaim id="a" title="ادعاء" onDeleted={onDeleted} />);
    fireEvent.click(screen.getByRole("button", { name: "حذف الادعاء: ادعاء" }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "حذف" }));
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(remove).toHaveBeenCalledWith("a");
  });

  it("does nothing when cancelled, and keeps the dialog with the error when it fails", async () => {
    failure = new Error("DEFAME is off");
    show(<DeleteClaim id="a" title="ادعاء" />);
    fireEvent.click(screen.getByRole("button", { name: /حذف الادعاء/ }));
    fireEvent.click(await screen.findByRole("button", { name: "إلغاء" }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /حذف الادعاء/ }));
    fireEvent.click(await screen.findByRole("button", { name: "حذف" }));
    expect((await screen.findByRole("alert")).textContent).toBe("DEFAME is off");
  });
});
