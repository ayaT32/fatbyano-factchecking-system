import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/lib/i18n";

const lookupAddress = vi.hoisted(() => vi.fn());
vi.mock("@/lib/factcheck.functions", () => ({ lookupAddress }));
const { AddressSearch } = await import("@/components/factcheck/address-search");

function search(text: string) {
  localStorage.setItem("meeno-lang", "en");
  render(
    <I18nProvider>
      <AddressSearch />
    </I18nProvider>,
  );
  fireEvent.change(screen.getByLabelText("Address or place name"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

// DECISIONS.md #57
describe("address search", () => {
  afterEach(() => {
    cleanup();
    lookupAddress.mockReset();
  });

  it("lists the places with map links and OpenStreetMap's credit", async () => {
    lookupAddress.mockResolvedValue({
      results: [{ display_name: "Cairo, Egypt", latitude: 30.0444, longitude: 31.2357, type: "x" }],
    });
    search(" Cairo ");
    expect(await screen.findByText("Cairo, Egypt")).toBeTruthy();
    expect(lookupAddress).toHaveBeenCalledWith({ data: { address: "Cairo" } });
    expect(screen.getByRole("link", { name: "Map" }).getAttribute("href")).toContain(
      "q=30.0444,31.2357",
    );
    expect(screen.getByText(/OpenStreetMap contributors/)).toBeTruthy();
  });

  it("says when nothing is found or the search fails", async () => {
    lookupAddress.mockResolvedValue({ results: [] });
    search("Nowhere");
    expect(await screen.findByText("No place found for this address.")).toBeTruthy();
    cleanup();
    lookupAddress.mockRejectedValue(new Error("offline"));
    search("Cairo");
    expect((await screen.findByRole("alert")).textContent).toContain("failed");
  });
});
