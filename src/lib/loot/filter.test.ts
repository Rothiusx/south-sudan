import { describe, expect, it } from "vitest";

import { parseItemReference } from "#/lib/item-reference";

import type { LootSearch } from "./filter";
import { filterAwards, lootSearchSchema, toDiscordText } from "./filter";
import type { Character, LootAward, Raid } from "./loot.server";
import { getPlayerTotals } from "./totals";

const bis = {
  color: "#ffffff",
  countsAsLoot: true,
  isBigUpgrade: true,
  isHighlight: true,
  name: "BiS",
  order: 0,
};
const os = {
  ...bis,
  isBigUpgrade: false,
  isHighlight: false,
  name: "OS",
  order: 1,
};

const main: Character = {
  id: 1,
  isMain: true,
  name: "Mira Kestrel",
  player: "Mira Kestrel",
  playerClass: "PALADIN",
  playerId: 1,
};
const alt = {
  ...main,
  id: 2,
  isMain: false,
  name: "Tiny Kestrel",
  playerClass: "MAGE",
};
const other = {
  ...main,
  id: 3,
  name: "Aldren Voss",
  player: "Aldren Voss",
  playerId: 2,
};

const createLoot = (
  id: number,
  overrides: Partial<LootAward> = {}
): LootAward => ({
  character: main,
  contenderCount: 0,
  countsAsLoot: true,
  id,
  instance: "Hyjal Summit",
  isExcluded: false,
  isHidden: false,
  item: { id: 900_001, name: "Emberforged Greatblade", type: "Swords" },
  raidDate: "2026-12-16",
  raidId: 16,
  replaced: [],
  response: "BiS",
  slot: "Two-Hand",
  status: "value",
  value: bis,
  ...overrides,
});

const awards = [
  createLoot(1, {
    raidDate: "2026-12-27",
    raidId: 27,
    response: "OS",
    value: os,
  }),
  createLoot(2, { character: alt }),
  createLoot(3, {
    character: other,
    instance: "Onyxia's Lair",
    item: { id: 900_002, name: "Lightwoven Hood", type: null },
  }),
  createLoot(4, {
    countsAsLoot: false,
    isHidden: true,
    response: "Disenchant",
  }),
];

describe(filterAwards, () => {
  it.each<{ ids: number[]; search: LootSearch }>([
    { ids: [1, 2, 3], search: {} },
    { ids: [1, 2, 3, 4], search: { showHidden: true } },
    { ids: [1, 2], search: { player: 1 } },
    { ids: [2], search: { playerClass: "MAGE" } },
    { ids: [3], search: { item: " HOOD " } },
    { ids: [3], search: { type: "Unknown" } },
    { ids: [3], search: { instance: "Onyxia's Lair" } },
    { ids: [1], search: { response: "OS" } },
    { ids: [1], search: { from: "2026-12-17" } },
    { ids: [2, 3], search: { to: "2026-12-16" } },
    { ids: [2], search: { player: 1, to: "2026-12-20" } },
  ])("finds $ids for $search", ({ ids, search }) => {
    expect(filterAwards(awards, search).map(({ id }) => id)).toStrictEqual(ids);
  });

  it("ignores filters that make no sense", () => {
    expect(
      lootSearchSchema.parse({ from: "yesterday", item: "Hood", player: "x" })
    ).toStrictEqual({ from: undefined, item: "Hood", player: undefined });
  });
});

describe(toDiscordText, () => {
  it("has one line per character and nothing hidden", () => {
    const raid = {
      name: "Hyjal Summit, Mira Kestrel’s group",
      raidDate: "2026-12-16",
    };

    expect(toDiscordText(raid, awards)).toBe(
      [
        "**Loot of Hyjal Summit, Mira Kestrel’s group, Wed, 16 Dec 2026**",
        "Aldren Voss: Lightwoven Hood (BiS)",
        "Mira Kestrel: Emberforged Greatblade (OS)",
        "Tiny Kestrel: Emberforged Greatblade (BiS)",
      ].join("\n")
    );
  });
});

const present = (...ids: number[]) =>
  ids.map((characterId) => ({ characterId, status: "present" as const }));
const createRaid = (
  id: number,
  attended: Raid["attended"],
  overrides: Partial<Raid> = {}
): Raid => ({
  attended,
  id,
  instance: "Hyjal Summit",
  instanceSize: 20,
  isCounted: true,
  lootedBy: "Aldren Voss",
  name: "Hyjal Summit",
  raidDate: `2026-12-${id}`,
  ...overrides,
});
const getTotals = (raids: Raid[]) =>
  getPlayerTotals({ awards, characters: [alt, main, other], raids });

describe(getPlayerTotals, () => {
  it("adds up characters of one player and keeps them apart below", () => {
    const [player, single] = getTotals([]);

    expect(player).toMatchObject({
      attended: undefined,
      characters: [
        { lastBigUpgrade: undefined, name: "Mira Kestrel", total: 1 },
        { lastBigUpgrade: "2026-12-16", name: "Tiny Kestrel", total: 1 },
      ],
      counts: new Map([
        ["OS", 1],
        ["BiS", 1],
      ]),
      lastBigUpgrade: "2026-12-16",
      playerClass: "PALADIN",
      total: 2,
    });
    expect(single).toMatchObject({ characters: [], total: 1 });
  });

  it("counts a main and an alt in one raid as one raid", () => {
    const [player, single] = getTotals([
      createRaid(16, present(1, 2)),
      createRaid(20, present(1)),
    ]);

    expect(player).toMatchObject({
      attended: 2,
      bigUpgradesPerRaid: 0.5,
      characters: [{ attended: 2 }, { attended: 1 }],
    });
    expect(single).toMatchObject({
      attended: 0,
      bigUpgradesPerRaid: undefined,
    });
  });

  it("counts two groups on one night as two raids, but not Onyxia", () => {
    const night = { raidDate: "2026-12-16" };
    const [player, single] = getTotals([
      createRaid(16, present(1), night),
      createRaid(17, present(2), night),
      createRaid(18, present(1, 3), { ...night, isCounted: false }),
    ]);

    expect(player).toMatchObject({
      attended: 2,
      characters: [{ attended: 1 }, { attended: 1 }],
    });
    expect(single).toMatchObject({ attended: 0 });
  });

  it("leaves raids without a checklist out of what is per raid", () => {
    const [player] = getTotals([
      createRaid(16, []),
      createRaid(27, [{ characterId: 1, status: "bench" }]),
    ]);

    // The only BiS was on the 16th, which has no checklist.
    expect(player).toMatchObject({ attended: 1, bigUpgradesPerRaid: 0 });
  });
});

describe(parseItemReference, () => {
  it.each([
    {
      expected: [{ id: 900_010, name: "Old Sword" }],
      text: "|cffa335ee|Hitem:900010::::::::60:::::|h[Old Sword]|h|r",
    },
    { expected: [{ id: null, name: "Old Sword" }], text: "[Old Sword]" },
    { expected: [], text: "" },
    { expected: [], text: null },
  ])("reads $text", ({ expected, text }) => {
    expect(parseItemReference(text)).toStrictEqual(expected);
  });
});
