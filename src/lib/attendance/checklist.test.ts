import { describe, expect, it } from "vitest";

import { isSimilarName } from "#/lib/players/similar-name";

import { addNames, buildChecklist, setStatus } from "./checklist";

const createDate = (raidDate: string, ...names: string[]) => ({
  people: names.map((name) => ({ name, playerClass: "MAGE" })),
  raidDate,
});
const off = { status: "off" as const };

const getNames = (people: { name: string }[]) => people.map(({ name }) => name);

describe(buildChecklist, () => {
  it("starts with who appeared, then who was there on the last dates", () => {
    const { appeared, others } = buildChecklist(
      "2026-12-27",
      [
        createDate("2026-12-27", "Mira Kestrel", "Aldren Voss"),
        createDate("2026-12-27", "MIRA KESTREL"),
        createDate("2026-12-16", "Mira Kestrel", "Tomáš Dvořák"),
      ],
      off
    );

    expect(getNames(appeared)).toStrictEqual(["Aldren Voss", "MIRA KESTREL"]);
    expect(getNames(others)).toStrictEqual(["Tomáš Dvořák"]);
  });

  it("only looks at the last four other dates", () => {
    const { others } = buildChecklist(
      "2026-12-27",
      ["01", "05", "10", "15", "20", "27"].map((day) =>
        createDate(`2026-12-${day}`, `Player ${day}`)
      ),
      off
    );

    expect(getNames(others)).toStrictEqual([
      "Player 05",
      "Player 10",
      "Player 15",
      "Player 20",
    ]);
  });
});

describe("people in the logs", () => {
  it("appeared, and strangers are only listed", () => {
    const { appeared, others } = buildChecklist(
      "2026-12-27",
      [createDate("2026-12-27", "Mira Kestrel")],
      {
        present: [
          { name: "mira kestrel", playerClass: null },
          { name: "Aldren Voss", playerClass: "ROGUE" },
        ],
        status: "found",
        strangers: [{ name: "Passing Stranger", playerClass: null }],
      }
    );

    expect(appeared).toStrictEqual([
      { name: "Aldren Voss", playerClass: "ROGUE" },
      { name: "Mira Kestrel", playerClass: "MAGE" },
    ]);
    expect(getNames(others)).toStrictEqual(["Passing Stranger"]);
  });
});

describe("ticking", () => {
  const entries = [{ name: "Mira Kestrel", status: "bench" as const }];

  it("adds pasted names once and keeps who is already ticked", () => {
    expect(
      addNames(entries, "mira kestrel\r\n\n  Aldren   Voss \naldren voss")
    ).toStrictEqual([
      { name: "Mira Kestrel", status: "bench" },
      { name: "aldren voss", status: "present" },
    ]);
  });

  it("changes and removes a status", () => {
    expect(setStatus(entries, "MIRA KESTREL", "present")).toStrictEqual([
      { name: "MIRA KESTREL", status: "present" },
    ]);
    expect(setStatus(entries, "mira kestrel", null)).toStrictEqual([]);
  });
});

describe(isSimilarName, () => {
  it.each([
    { a: "Mira Kestrel", b: "Tiny Kestrel", expected: true },
    { a: "Mira Kestrel", b: "MIRA Voss", expected: true },
    { a: "Mira Kestrel", b: "Aldren Voss", expected: false },
    { a: "Mira Vo", b: "Aldren Vo", expected: false },
  ])("$a and $b: $expected", ({ a, b, expected }) => {
    expect(isSimilarName(a, b)).toBe(expected);
  });
});
