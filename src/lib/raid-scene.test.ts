import { describe, expect, it } from "vitest";

import { defaultScene, getScene, rankInstances } from "./raid-scene";

describe("raid scenes", () => {
  it("puts the raid with the most loot first", () => {
    const awards = ["Onyxia's Lair", "Hyjal Summit", "Hyjal Summit"].map(
      (instance) => ({ instance })
    );

    expect(rankInstances(awards)).toStrictEqual([
      "Hyjal Summit",
      "Onyxia's Lair",
    ]);
  });

  it("falls back to Hyjal for raids without a picture", () => {
    expect(getScene("Onyxia's Lair")).not.toBe(defaultScene);
    expect(getScene("Hyjal Summit")).toBe(defaultScene);
    expect(getScene("Molten Core")).toBe(defaultScene);
    expect(getScene()).toBe(defaultScene);
  });
});
