import { describe, expect, it } from "vitest";
import { modeName } from "@/lib/factcheck/names";
import { choicesOf, modeOf } from "@/lib/factcheck/types";

// Review modes are any combination of the choices (DECISIONS.md #32, #46; DEFAME DECISIONS.md #54, #71)
describe("review modes", () => {
  it("stores the ticked choices in one fixed order, or auto", () => {
    expect(modeOf([])).toBe("auto");
    expect(modeOf(["verdict", "search"])).toBe("search,verdict");
  });

  it("reads stored modes back, including choices that are gone (DEFAME #93)", () => {
    expect(choicesOf("auto")).toEqual([]);
    expect(choicesOf("search,verdict")).toEqual(["search", "verdict"]);
    expect(choicesOf("plan")).toEqual([]); // no pause after the plan any more
    expect(choicesOf("plan,disagreement")).toEqual(["verdict"]); // part of the verdict pause now
    expect(choicesOf("supervised")).toEqual(["verdict"]);
    expect(choicesOf(null)).toEqual([]);
  });

  it("names a mode for the pill and the history", () => {
    expect(modeName("auto", "en")).toBe("Auto");
    expect(modeName("search,verdict", "en")).toBe("After the search + After the verdict");
    expect(modeName("verdict", "ar")).toBe("بعد الحكم");
  });
});
