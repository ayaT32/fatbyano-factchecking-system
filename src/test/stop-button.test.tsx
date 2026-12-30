import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StopButton } from "@/components/factcheck/stop-button";
import { I18nProvider } from "@/lib/i18n";

afterEach(cleanup);

const button = (name: RegExp) => screen.getByRole("button", { name });
const show = (onStop: () => Promise<void>) =>
  render(
    <I18nProvider>
      <StopButton onStop={onStop} />
    </I18nProvider>,
  );

// The stop button (DECISIONS.md #48)
it("stops only after a confirmation", async () => {
  const onStop = vi.fn(async () => {});
  show(onStop);
  fireEvent.click(button(/^(إيقاف|Stop)$/));
  fireEvent.click(button(/متابعة الفحص|Keep checking/));
  expect(onStop).not.toHaveBeenCalled();
  fireEvent.click(button(/^(إيقاف|Stop)$/));
  fireEvent.click(button(/أوقف الفحص|Stop the check/));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(onStop).toHaveBeenCalledTimes(1);
});

it("stays open and says why if it can't be stopped", async () => {
  show(async () => {
    throw new Error("The claim is not being checked any more.");
  });
  fireEvent.click(button(/^(إيقاف|Stop)$/));
  fireEvent.click(button(/أوقف الفحص|Stop the check/));
  expect((await screen.findByRole("alert")).textContent).toContain("not being checked");
  expect(screen.getByRole("alertdialog")).toBeTruthy();
});
