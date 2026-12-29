import { describe, expect, it } from "vitest";
import { checkLink, claimTypeParam } from "@/lib/factcheck/links";
import { CLAIM_TYPE_NAMES, TOOL_NAMES } from "@/lib/factcheck/names";
import {
  DEFAULT_TOOLS,
  SWITCHABLE_TOOLS,
  TOOLS,
  agentTools,
  selectedImageChecks,
} from "@/lib/factcheck/types";

// Health / General claim modes and the per-claim tool switches (DECISIONS.md #34)
describe("claim types and tools", () => {
  it("gives each claim type its own page, and reads it back from the URL", () => {
    expect(checkLink("health")()).toBe("/check?type=health");
    expect(checkLink("general")("abc")).toBe("/check/abc?type=general");
    expect(claimTypeParam("health")).toBe("health");
    expect(claimTypeParam("anything else")).toBeUndefined();
  });

  it("names both claim types in Arabic and English", () => {
    expect(CLAIM_TYPE_NAMES.health.en).toBe("Health claim");
    expect(CLAIM_TYPE_NAMES.general.ar).toBe("ادعاء عام");
  });

  it("names every tool, and every default tool exists", () => {
    for (const tool of TOOLS) expect(TOOL_NAMES[tool].en).toBeTruthy();
    for (const tool of DEFAULT_TOOLS) expect(TOOLS).toContain(tool);
    expect(SWITCHABLE_TOOLS).toEqual(
      expect.arrayContaining(["ocr", "image_checks", "geolocation"]),
    );
  });

  it("starts with web search only, so no optional tool or image check runs", () => {
    expect(DEFAULT_TOOLS).toEqual(["web_search", "reverse_image"]);
    expect(DEFAULT_TOOLS.some((t) => SWITCHABLE_TOOLS.includes(t))).toBe(false);
    expect(selectedImageChecks(DEFAULT_TOOLS)).toEqual([]);
  });

  it("runs only the image checks the user switched on", () => {
    expect(selectedImageChecks(["web_search", "ocr"])).toEqual(["ocr"]);
    expect(selectedImageChecks(["image_checks"])).toEqual([
      "ai_detection",
      "community_forensics",
      "provenance",
      "trufor",
    ]);
    expect(selectedImageChecks(["web_search", "geolocation"])).toEqual([]);
  });

  it("never gives OCR or the image checks to the agent", () => {
    expect(agentTools(["ocr", "image_checks", "geolocation", "metadata", "web_search"])).toEqual([
      "geolocation",
      "metadata",
    ]);
  });
});
