import { describe, expect, it } from "vitest";

import type { ResponseUsage } from "./draft";
import {
  addValue,
  assignName,
  countUses,
  describeEffects,
  findOwner,
  mergeValue,
  moveValue,
  removeName,
  responseDraftSchema,
  startEditing,
  toDraft,
  updateValue,
} from "./draft";
import type { ResponseValue } from "./resolve";

const values: ResponseValue[] = [
  {
    color: "#f59e0b",
    countsAsLoot: true,
    id: 1,
    name: "BiS",
    names: ["Super BiS"],
    visibleTo: "members",
  },
  {
    color: "#60a5fa",
    countsAsLoot: true,
    id: 2,
    name: "OS",
    names: ["Offspec"],
    visibleTo: "members",
  },
  {
    color: "#a1a1aa",
    countsAsLoot: false,
    id: 3,
    name: "Disenchant",
    names: ["Button5"],
    visibleTo: "officers",
  },
];

const usage: ResponseUsage = {
  corrected: [{ count: 1, valueId: 2 }],
  names: [
    { count: 9, name: "Greed" },
    { count: 3, name: "OFFSPEC" },
    { count: 13, name: "Button5" },
  ],
};

const started = startEditing(values);
const [bis, os, disenchant] = ["value-1", "value-2", "value-3"] as const;

const getEffects = (edited: typeof started) =>
  describeEffects(values, edited, usage);

describe("editing", () => {
  it("moves a name, so it only belongs to one value", () => {
    const edited = assignName(started, bis, " offspec ");

    expect(edited.values.map(({ names }) => names)).toStrictEqual([
      ["Super BiS", "offspec"],
      [],
      ["Button5"],
    ]);
  });

  it("gives a new value its own name", () => {
    const edited = addValue(started, "Banking");

    expect(findOwner(edited, "banking")?.name).toBe("Banking");
    expect(responseDraftSchema.safeParse(toDraft(edited)).success).toBeTruthy();
  });

  it("changes the order", () => {
    const names = moveValue(started, os, -1).values.map(({ name }) => name);

    expect(names).toStrictEqual(["OS", "BiS", "Disenchant"]);
    expect(moveValue(started, bis, -1)).toStrictEqual(started);
  });

  it("follows a value that is merged twice", () => {
    const edited = mergeValue(mergeValue(started, os, bis), bis, disenchant);

    expect(toDraft(edited)).toMatchObject({
      merged: [
        { from: 2, into: "Disenchant" },
        { from: 1, into: "Disenchant" },
      ],
      values: [{ names: ["Button5", "Super BiS", "Offspec"] }],
    });
  });

  it.each([
    { edited: updateValue(started, os, { name: "bis" }), problem: "names" },
    { edited: updateValue(started, os, { name: " " }), problem: "empty" },
    {
      edited: updateValue(started, os, { names: ["super bis"] }),
      problem: "button names",
    },
  ])("refuses a draft with wrong $problem", ({ edited }) => {
    expect(responseDraftSchema.safeParse(toDraft(edited)).success).toBeFalsy();
  });
});

describe(countUses, () => {
  it("counts names and corrections", () => {
    expect([...countUses(values, usage)]).toStrictEqual([
      [1, 0],
      [2, 4],
      [3, 13],
    ]);
  });
});

describe(describeEffects, () => {
  it("is empty when no awards change", () => {
    expect(getEffects(started)).toStrictEqual([]);
    expect(
      getEffects(updateValue(started, bis, { name: "Best" }))
    ).toStrictEqual([]);
  });

  it("shows what assigning an unknown name does", () => {
    expect(getEffects(assignName(started, os, "Greed"))).toStrictEqual([
      "9 awards change from Unknown to OS",
      "9 awards start counting as loot",
    ]);
  });

  it("shows what removing a name does", () => {
    expect(getEffects(removeName(started, "Offspec"))).toStrictEqual([
      "3 awards change from OS to Unknown",
      "3 awards stop counting as loot",
    ]);
  });

  it("adds up names and corrections of a merged value", () => {
    expect(getEffects(mergeValue(started, os, bis))).toStrictEqual([
      "4 awards change from OS to BiS",
    ]);
  });

  it("shows when awards become visible", () => {
    const edited = updateValue(started, disenchant, { visibleTo: "members" });

    expect(getEffects(edited)).toStrictEqual([
      "13 awards start being visible to members",
    ]);
  });
});
