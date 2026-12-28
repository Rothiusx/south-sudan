import { describe, expect, it } from "vitest";

import type { ButtonLabel, ResponseValue, WinnerResponse } from "./resolve";
import { createResolver, getResponseName, isVisibleToMembers } from "./resolve";

const createValue = (
  id: number,
  name: string,
  names: string[],
  visibleTo: ResponseValue["visibleTo"] = "members"
): ResponseValue => ({
  color: "#ffffff",
  countsAsLoot: visibleTo === "members",
  id,
  name,
  names,
  visibleTo,
});

const values = [
  createValue(1, "BiS", ["Super BiS"]),
  createValue(2, "OS", ["Offspec/Greed"]),
  createValue(3, "Disenchant", ["Button5"], "officers"),
];

const createLabel = (overrides: Partial<ButtonLabel>): ButtonLabel => ({
  label: "Super BiS",
  lootedBy: "Aldren Voss",
  raidDate: "2026-12-16",
  responseId: "2",
  typeCode: "default",
  ...overrides,
});

const labels = [
  createLabel({}),
  createLabel({ label: "Offspec/Greed", raidDate: "2026-12-27" }),
  createLabel({ label: "Button5", typeCode: "INVTYPE_HEAD" }),
];

const winner: WinnerResponse = {
  isAwardReason: false,
  lootedBy: "Aldren Voss",
  raidDate: "2026-12-16",
  response: "Response",
  responseId: "2",
  typeCode: "default",
};

const resolve = (
  overrides: Partial<WinnerResponse>,
  correctedTo: number | null = null
) =>
  getResponseName(
    createResolver(values, labels).resolveWinner(
      { ...winner, ...overrides },
      correctedTo
    )
  );

describe(createResolver, () => {
  it("ignores case and extra spaces in names", () => {
    expect(resolve({ response: " SUPER  BIS " })).toBe("BiS");
  });

  it("keeps the raw name when it isn't assigned", () => {
    expect(resolve({ response: "Banking" })).toBe("Banking");
  });

  it("uses the name from the same date for a placeholder", () => {
    expect(resolve({})).toBe("BiS");
    expect(resolve({ raidDate: "2026-12-27" })).toBe("OS");
  });

  it("uses the closest date when the same one has no name", () => {
    expect(resolve({ raidDate: "2026-12-18" })).toBe("BiS");
    expect(resolve({ raidDate: "2026-12-25" })).toBe("OS");
  });

  it("keeps the buttons of each item type apart", () => {
    expect(resolve({ typeCode: "INVTYPE_HEAD" })).toBe("Disenchant");
    expect(resolve({ typeCode: null })).toBe("BiS");
  });

  it("uses the default buttons when an item type has no names", () => {
    expect(resolve({ typeCode: "INVTYPE_CHEST" })).toBe("BiS");
  });

  it("never borrows a name from another master looter", () => {
    expect(resolve({ lootedBy: "Mira Kestrel" })).toBe("Button 2 (unknown)");
    expect(resolve({ lootedBy: null })).toBe("Button 2 (unknown)");
  });

  it("treats statuses as no request", () => {
    expect(resolve({ response: "Pass", responseId: "PASS" })).toBe(
      "No request"
    );
  });

  it("only looks at the text of an award reason", () => {
    expect(resolve({ isAwardReason: true, response: "Banking" })).toBe(
      "Banking"
    );
    expect(resolve({ isAwardReason: true, response: "" })).toBe(
      "Button 2 (unknown)"
    );
  });

  it("lets a correction beat the settings", () => {
    expect(resolve({ response: "Super BiS" }, 2)).toBe("OS");
  });
});

describe(isVisibleToMembers, () => {
  it.each([
    { expected: true, response: "Super BiS", responseId: "1" },
    { expected: true, response: "Banking", responseId: "1" },
    { expected: false, response: "Button5", responseId: "5" },
    { expected: false, response: "Pass", responseId: "PASS" },
  ])("$response: $expected", ({ expected, response, responseId }) => {
    const resolved = createResolver(values, labels).resolveWinner(
      { ...winner, response, responseId },
      null
    );

    expect(isVisibleToMembers(resolved)).toBe(expected);
  });
});
