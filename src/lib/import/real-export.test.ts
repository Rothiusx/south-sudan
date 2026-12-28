import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { toNameKey } from "#/lib/name-key";

import { parseExport } from "./parse-export";
import { buildPreview, countSmall, groupByDate } from "./preview";
import { toStored } from "./test-awards";

const playerExport = "player-export.txt";
const jsonExport = "history.json";
const context = {
  ignored: [],
  knownNameKeys: [],
  stored: [],
  responseNames: ["Upgrade"],
  uncountedNames: ["Button5", "Disenchant"],
};
const dates = new Set(["2026-12-16", "2026-12-27"]);

// Real guild data, which isn't in the repo. Numbers are from PLAN.md, appendix A.
describe.skipIf(!existsSync(playerExport) || !existsSync(jsonExport))(
  "our guild's exports",
  () => {
    it("matches the expected numbers", () => {
      const parsed = parseExport(readFileSync(playerExport, "utf-8"));
      const { awards, unreadable } = parsed;
      const characters = (list: typeof awards) =>
        new Set(list.map(({ player }) => toNameKey(player))).size;

      expect({
        all: awards.length,
        characters: characters(awards),
        skipped: countSmall(parsed),
        unreadable,
      }).toStrictEqual({
        all: 108,
        characters: 26,
        skipped: 28,
        unreadable: 0,
      });

      expect(groupByDate(parsed, context, false)).toMatchObject([
        { count: 48, raidDate: "2026-12-27" },
        { count: 32, raidDate: "2026-12-16" },
      ]);

      const preview = buildPreview(parsed, context, {
        dates,
        includeSmall: false,
      });

      expect({
        characters: characters(preview.new),
        imported: preview.new.length,
        items: new Set(preview.new.map(({ itemId }) => itemId)).size,
        onyxia: preview.new.filter(({ instance }) =>
          instance.startsWith("Onyxia")
        ).length,
        repeated: preview.repeated.length,
      }).toStrictEqual({
        characters: 26,
        imported: 80,
        items: 62,
        onyxia: 9,
        repeated: 1,
      });
    });

    it("has the same awards in both formats", () => {
      const stored = parseExport(
        readFileSync(playerExport, "utf-8")
      ).awards.map((award) => toStored(award));
      const json = parseExport(readFileSync(jsonExport, "utf-8"));
      const preview = buildPreview(
        json,
        { ...context, stored },
        { dates, includeSmall: false }
      );

      expect(json.awards).toHaveLength(32);
      expect([preview.new, preview.conflicts, preview.missing]).toStrictEqual([
        [],
        [],
        [],
      ]);

      const fields = preview.changed.flatMap(({ changes }) =>
        changes.map(({ field }) => field)
      );

      expect(new Set(fields)).toStrictEqual(new Set(["equipLoc", "subType"]));
    });
  }
);
