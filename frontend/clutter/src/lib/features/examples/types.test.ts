import { describe, expect, it } from "vitest";
import { combosText, exampleCombos, levelLook } from "./types";

describe("exampleCombos", () => {
  const name = (c: string) => c.toUpperCase();
  it("is each cloud alone, the first with each it is shared with, or all of them for a split example", () => {
    expect(exampleCombos({ clouds: ["a", "b"], split: false })).toEqual([["a"], ["b"]]);
    expect(exampleCombos({ clouds: ["a"], shared_with: ["b", "c"], split: false })).toEqual([["a"], ["a", "b"], ["a", "c"]]);
    expect(exampleCombos({ clouds: ["b", "a"], split: true })).toEqual([["b", "a"]]);
  });

  it("is worded for a screen reader", () => {
    expect(combosText([["a"], ["b"]], name)).toBe("A or B");
    expect(combosText([["a"], ["a", "b"]], name)).toBe("A, or A and B together");
    expect(combosText([["b", "a"]], name)).toBe("B and A together");
  });
});

describe("levelLook", () => {
  it("gives each level its own label and a distinct tone", () => {
    const looks = (["starter", "intermediate", "advanced"] as const).map(levelLook);
    expect(looks.map((l) => l.label)).toEqual(["Starter", "Intermediate", "Advanced"]);
    expect(new Set(looks.map((l) => l.tone)).size).toBe(3);
    expect(looks.some((l) => l.tone === "neutral")).toBe(false);
  });

  it("shows a level it does not know by its own name, in the neutral tone", () => {
    expect(levelLook("expert")).toEqual({ label: "expert", tone: "neutral" });
  });
});
