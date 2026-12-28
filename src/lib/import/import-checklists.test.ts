import { describe, expect, it } from "vitest";

import { getRaidKey } from "./award";
import { getImportChecklists } from "./import-checklists";
import { createAward } from "./test-awards";

describe(getImportChecklists, () => {
  const award = createAward(0, { player: "Mira Kestrel" });
  const options = {
    awards: [award],
    dates: new Set(["2026-12-16"]),
    logged: [],
    recent: [],
    recordedRaids: [],
    stored: [],
  };

  it("ticks strangers from the logs who won loot in the same import", () => {
    const other = createAward(1, {
      instance: "Onyxia's Lair",
      player: "Aldren Voss",
    });
    const [, checklist] = getImportChecklists({
      ...options,
      awards: [award, other],
      logged: [
        {
          logged: {
            present: [{ name: "Aldren Voss", playerClass: "ROGUE" }],
            status: "found",
            strangers: [
              { name: "MIRA KESTREL", playerClass: "PALADIN" },
              { name: "Passing Stranger", playerClass: null },
            ],
          },
          raid: getRaidKey(other),
        },
      ],
    });

    expect(checklist?.entries.map(({ name }) => name)).toStrictEqual([
      "Aldren Voss",
      "MIRA KESTREL",
    ]);
    expect(checklist?.checklist.others).toStrictEqual([
      { name: "Passing Stranger", playerClass: null },
    ]);
  });

  it("has one for each group that isn't recorded yet", () => {
    const second = createAward(1, {
      lootedBy: "Tiny Kestrel",
      player: "Tiny Kestrel",
    });
    const both = { ...options, awards: [award, second] };

    expect(
      getImportChecklists(both).map(({ entries, name }) => [
        name,
        entries.map((entry) => entry.name),
      ])
    ).toStrictEqual([
      ["Example Raid, Aldren Voss’s group", ["Mira Kestrel"]],
      ["Example Raid, Tiny Kestrel’s group", ["Tiny Kestrel"]],
    ]);
    expect(
      getImportChecklists({ ...both, recordedRaids: [getRaidKey(award)] }).map(
        ({ name }) => name
      )
    ).toStrictEqual(["Example Raid, Tiny Kestrel’s group"]);
  });
});
