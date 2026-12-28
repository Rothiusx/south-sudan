import { describe, expect, it } from "vitest";

import { getRaidDate } from "./award";
import { getImportChecklists } from "./import-checklists";
import { createAward } from "./test-awards";

describe(getImportChecklists, () => {
  it("ticks people from a larger raid who won loot in the same import", () => {
    const award = createAward(0, { player: "Mira Kestrel" });
    const otherDate = "2026-12-27";
    const [, checklist] = getImportChecklists({
      awards: [award],
      dates: new Set([getRaidDate(award.sourceId), otherDate]),
      logged: [
        {
          raid: {
            present: [{ name: "Aldren Voss", playerClass: "ROGUE" }],
            status: "found",
            strangers: [
              { name: "MIRA KESTREL", playerClass: "PALADIN" },
              { name: "Passing Stranger", playerClass: null },
            ],
          },
          raidDate: otherDate,
        },
      ],
      recent: [],
      recordedDates: [],
      stored: [],
    });

    expect(checklist?.entries.map(({ name }) => name)).toStrictEqual([
      "Aldren Voss",
      "MIRA KESTREL",
    ]);
    expect(checklist?.checklist.others).toStrictEqual([
      { name: "Passing Stranger", playerClass: null },
    ]);
  });
});
