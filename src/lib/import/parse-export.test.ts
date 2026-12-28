import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { getAwardedAt, getRaidDate } from "./award";
import { parseExport } from "./parse-export";

const fixture = readFileSync("fixtures/player-export.txt", "utf-8");

describe(parseExport, () => {
  it.each([
    ["double", fixture],
    ["single", fixture.replaceAll("||", "|")],
  ])("reads the Player Export fixture with %s pipes", (_pipes, text) => {
    const { awards, format, unreadable } = parseExport(text);

    expect({ format, unreadable }).toStrictEqual({
      format: "player_export",
      unreadable: 0,
    });
    expect(awards).toMatchObject([
      {
        contenders: [
          { name: "Tomáš Dvořák", ilvl: 60.5, responseId: "1", roll: 12 },
          {
            ilvl: 63,
            name: "Mira Kestrel",
            note: "minor for me",
            responseId: "2",
            roll: 41,
            votes: 1,
          },
        ],
        instance: "Example Raid",
        instanceSize: 10,
        isAwardReason: false,
        itemId: 900_001,
        itemName: "Emberforged Greatblade",
        note: 'last "slot", 100% | pls ^~',
        player: "Aldren Voss",
        playerClass: "WARRIOR",
        response: "BIS",
        responseId: "1",
        sourceId: "1797453730-0",
        votes: 3,
      },
      {
        contenders: undefined,
        instanceSize: 20,
        itemId: 900_002,
        itemName: "Lightwoven Hood",
        note: null,
        player: "Mira Kestrel",
        response: "Upgrade",
        responseId: "2",
        sourceId: "1797981295-4",
      },
      {
        contenders: undefined,
        isAwardReason: true,
        itemId: 900_003,
        itemName: "Cracked Totem",
        player: "Mira Kestrel",
        response: "Disenchant",
        responseId: "1",
        sourceId: "1797981601-5",
      },
    ]);
  });

  it("takes the time and raid date from the ID", () => {
    expect(getAwardedAt("1797453730-0").toISOString()).toBe(
      "2026-12-16T20:42:10.000Z"
    );
    expect(
      ["1797453730-0", "1797981295-4", "1797981601-5"].map(getRaidDate)
    ).toStrictEqual(["2026-12-16", "2026-12-22", "2026-12-22"]);
  });

  it("skips entries it can't read instead of failing", () => {
    const { awards, unreadable } = parseExport(
      fixture.replace("Hitem:900003", "Hspell:1")
    );

    expect(awards).toHaveLength(2);
    expect(unreadable).toBe(1);
  });

  it.each([
    ["", "isn't a RCLootCouncil export"],
    ["hello there", "isn't a RCLootCouncil export"],
    ["^hello", "isn't a Player Export"],
    ['[{"id": "17974', "cut off or damaged"],
    ["[]", "no awards"],
    ["^1^T^t^^", "no awards"],
  ])("explains what is wrong with %j", (text, message) => {
    expect(() => parseExport(text)).toThrow(message);
  });
});
