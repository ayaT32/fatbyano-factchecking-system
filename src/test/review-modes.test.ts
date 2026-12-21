import { describe, expect, it } from "vitest";
import { modeName } from "@/lib/factcheck/names";
import { choicesOf, modeOf } from "@/lib/factcheck/types";

// Review modes are any combination of the choices (DECISIONS.md #32, #46; DEFAME DECISIONS.md #54, #71)
describe("review modes", () => {
  it("stores the ticked choices in one fixed order, or auto", () => {
    expect(modeOf([])).toBe("auto");
    expect(modeOf(["disagreement", "plan"])).toBe("plan,disagreement");
    expect(modeOf(["verdict", "disagreement", "plan"])).toBe("plan,verdict,disagreement");
    expect(modeOf(["verdict", "search", "plan"])).toBe("plan,search,verdict");
  });

  it("reads stored modes back, including the removed supervised mode", () => {
    expect(choicesOf("auto")).toEqual([]);
    expect(choicesOf("plan,verdict")).toEqual(["plan", "verdict"]);
    expect(choicesOf("supervised")).toEqual(["plan", "disagreement"]);
    expect(choicesOf(null)).toEqual([]);
  });

  it("names a mode for the pill and the history", () => {
    expect(modeName("auto", "en")).toBe("Auto");
    expect(modeName("plan,disagreement", "en")).toBe("After the plan + At a disagreement");
    expect(modeName("verdict", "ar")).toBe("بعد الحكم");
  });
});
