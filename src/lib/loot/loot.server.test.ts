import { existsSync, readFileSync } from "node:fs";

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authSchema from "#/db/auth-schema";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema";
import { readAuditLog } from "#/lib/audit/audit.server";
import type { Award, Contender } from "#/lib/import/award";
import {
  finishImport,
  saveAwards,
  startImport,
} from "#/lib/import/import.server";
import { parseExport } from "#/lib/import/parse-export";
import { createAward } from "#/lib/import/test-awards";
import { readResponses } from "#/lib/responses/responses.server";
import { saveSettings } from "#/lib/settings.server";

import { saveCorrection } from "./correction.server";
import {
  readAwardDetails,
  readItem,
  readLoot,
  readPlayer,
} from "./loot.server";
import { getPlayerTotals } from "./totals";

vi.mock(import("#/db/index.server"));

const officer = "officer";
const jsonExport = "history.json";

const runImport = async (awards: Award[]) => {
  const importId = await startImport("player_export", officer);
  await saveAwards(importId, awards, officer);
  await finishImport(
    { attendance: [], ignore: [], importId, remove: [], restore: [] },
    officer
  );
};

const createContender = (
  name: string,
  overrides: Partial<Contender> = {}
): Contender => ({
  ilvl: 60.5,
  name,
  note: `secret note of ${name}`,
  playerClass: "WARRIOR",
  responseId: "2",
  roll: 12,
  votes: 77,
  ...overrides,
});

/** Labels for the buttons, and one award with every kind of contender. */
const contested = createAward(5, {
  contenders: [
    createContender("Low Roll"),
    createContender("High Roll", { roll: 90 }),
    createContender("Best In Slot", { responseId: "1" }),
    createContender("Dis Enchanter", { responseId: "5" }),
  ],
  itemId: 900_005,
  itemName: "Contested Blade",
  note: "secret note of the winner",
  votes: 77,
});
const awards = [
  createAward(0, { response: "Super BiS", responseId: "1" }),
  createAward(1, {
    itemId: 900_002,
    itemName: "Shard Source",
    player: "Dis Enchanter",
    response: "Disenchant",
    responseId: "5",
  }),
  createAward(2, { contenders: [] }),
  contested,
];

const findAward = async (role: "member" | "officer", item: string) => {
  const loot = await readLoot(role);
  return loot.awards.find((award) => award.item.name === item);
};

const correct = async (
  item: string,
  correction: { excluded?: boolean; reason?: string; value?: string }
) => {
  const { values } = await readResponses();
  const award = await findAward("officer", item);
  await saveCorrection(
    {
      awardId: award?.id ?? 0,
      excluded: correction.excluded ?? false,
      reason: correction.reason ?? "",
      valueId: values.find(({ name }) => name === correction.value)?.id ?? null,
    },
    officer
  );
};

const getDetails = async (role: "member" | "officer", item: string) => {
  const award = await findAward("officer", item);
  return await readAwardDetails(role, award?.id ?? 0);
};

const getNames = (list: { character: { name: string } }[] | undefined) =>
  list?.map(({ character }) => character.name);

const countLoot = async (player: string) => {
  const totals = getPlayerTotals(await readLoot("member"));
  return totals.find(({ name }) => name === player)?.total;
};

describe("loot", () => {
  beforeEach(async () => {
    await db.delete(schema.awards);
    await db.delete(schema.imports);
    await db.delete(schema.characters);
    await db.delete(schema.players);
    await db.delete(schema.raids);
    await db.delete(schema.buttonLabels);
    await db.delete(schema.items);
    await db.delete(schema.settings);
    await db.delete(schema.auditLog);
    await db
      .insert(authSchema.user)
      .values({ email: "officer@example.com", id: officer, name: "Officer" })
      .onConflictDoNothing();
  });

  it("highlights Mob Type BiS without counting it as a big upgrade", async () => {
    const { values } = await readLoot("member");
    const getMarked = (key: "isBigUpgrade" | "isHighlight") =>
      values.filter((value) => value[key]).map(({ name }) => name);

    expect(getMarked("isBigUpgrade")).toStrictEqual(["BiS", "Upgrade"]);
    expect(getMarked("isHighlight")).toStrictEqual([
      "BiS",
      "Mob Type BiS",
      "Upgrade",
    ]);
  });

  describe("contenders", () => {
    beforeEach(async () => {
      await runImport(awards);
    });

    it("are counted", async () => {
      const loot = await readLoot("member");

      expect(
        loot.awards.map(({ contenderCount }) => contenderCount)
      ).toStrictEqual([3, 0, 0]);
    });

    it("are sorted by response and then roll", async () => {
      const details = await getDetails("member", "Contested Blade");

      expect(getNames(details?.contenders)).toStrictEqual([
        "Best In Slot",
        "High Roll",
        "Low Roll",
      ]);
    });

    it("with a hidden response are only for officers", async () => {
      const details = await getDetails("officer", "Contested Blade");

      expect(getNames(details?.contenders)).toContain("Dis Enchanter");
      await expect(
        getDetails("member", "Contested Blade")
      ).resolves.toMatchObject({ officer: null });
    });

    it("can be hidden from members completely", async () => {
      await saveSettings({ contendersVisibleTo: "officers" }, officer);
      const details = await getDetails("member", "Contested Blade");
      const award = await findAward("member", "Contested Blade");

      expect(details?.contenders).toStrictEqual([]);
      expect(award).toMatchObject({ contenderCount: 0 });
      await expect(readItem("member", 900_005)).resolves.toMatchObject({
        missed: [],
      });
    });
  });

  describe("what members get", () => {
    beforeEach(async () => {
      await runImport(awards);
      await correct("Contested Blade", { reason: "secret reason" });
    });

    it("has no notes, votes, reasons or hidden awards", async () => {
      const loot = await readLoot("member");
      const [first] = loot.characters;
      const everything = JSON.stringify([
        loot,
        await readPlayer("member", first?.playerId ?? 0),
        await readItem("member", 900_005),
        await getDetails("member", "Contested Blade"),
      ]);

      expect(everything).toContain("Contested Blade");
      expect(everything).not.toMatch(/secret|votes|note|77/iu);
      expect(everything).not.toMatch(/Disenchant|Dis Enchanter|Shard/u);
    });

    it("doesn't include hidden awards by ID", async () => {
      await expect(getDetails("member", "Shard Source")).resolves.toBeNull();
      await expect(readItem("member", 900_002)).resolves.toBeNull();
    });

    it("is more for officers", async () => {
      await expect(
        getDetails("officer", "Contested Blade")
      ).resolves.toMatchObject({
        officer: {
          correction: { reason: "secret reason" },
          note: "secret note of the winner",
          votes: 77,
        },
      });
    });
  });

  describe("missed items", () => {
    it("end when the character gets one", async () => {
      await runImport([
        ...awards,
        createAward(9, {
          itemId: 900_005,
          itemName: "Contested Blade",
          player: "Low Roll",
        }),
      ]);
      const item = await readItem("member", 900_005);

      expect(getNames(item?.missed)?.toSorted()).toStrictEqual([
        "Best In Slot",
        "High Roll",
      ]);
    });

    it("are on the player's page once, with how often they asked", async () => {
      await runImport([
        ...awards,
        { ...contested, sourceId: createAward(20).sourceId },
      ]);
      const loot = await readLoot("member");
      const asker = loot.characters.find(({ name }) => name === "High Roll");
      const player = await readPlayer("member", asker?.playerId ?? 0);

      expect(player?.characters).toMatchObject([
        {
          awards: [],
          missed: [{ item: { name: "Contested Blade" }, times: 2 }],
        },
      ]);
    });
  });

  describe("corrections", () => {
    beforeEach(async () => {
      await runImport(awards);
    });

    it("survive importing again and are in the audit log", async () => {
      await correct("Contested Blade", { reason: "Misclick", value: "OS" });
      await runImport([{ ...contested, note: "changed" }]);

      await expect(
        findAward("member", "Contested Blade")
      ).resolves.toMatchObject({ response: "OS" });
      await expect(readAuditLog()).resolves.toMatchObject({
        entries: [
          {
            action: "correct",
            actor: "Officer",
            changes: [
              { field: "reason", from: "none", to: "Misclick" },
              { field: "response", from: "none", to: "OS" },
            ],
            name: "Contested Blade to Mira Kestrel",
          },
        ],
      });
    });

    it("make a hidden award visible", async () => {
      await correct("Shard Source", { value: "Upgrade" });

      await expect(findAward("member", "Shard Source")).resolves.toMatchObject({
        countsAsLoot: true,
      });
    });

    it("can leave an award out of the totals", async () => {
      await expect(countLoot("Mira Kestrel")).resolves.toBe(3);

      await correct("Contested Blade", { excluded: true });

      await expect(countLoot("Mira Kestrel")).resolves.toBe(2);

      await correct("Contested Blade", {});

      await expect(countLoot("Mira Kestrel")).resolves.toBe(3);
      await expect(db.$count(schema.awardOverrides)).resolves.toBe(0);
    });

    it("are refused for a removed award", async () => {
      await db
        .update(schema.awards)
        .set({ deletedAt: new Date() })
        .where(eq(schema.awards.rawResponse, "Disenchant"));

      await expect(
        correct("Shard Source", { value: "Upgrade" })
      ).rejects.toThrow("doesn't exist anymore");
    });
  });

  // Real guild data, which isn't in the repo. The file has one date, 16 Dec.
  it.skipIf(!existsSync(jsonExport))(
    "has the same totals as counting the raw export",
    async () => {
      const text = readFileSync(jsonExport, "utf-8");
      await runImport(parseExport(text).awards);
      const raw = [...text.matchAll(/"player":\s*"(?<name>[^"]+)"/gu)].map(
        (match) => match.groups?.name ?? ""
      );
      const totals = getPlayerTotals(await readLoot("member"));
      const sum = (response: string) =>
        totals.reduce(
          (total, { counts }) => total + (counts.get(response) ?? 0),
          0
        );

      // Nobody disenchanted or passed that night, so every award counts.
      expect(
        Object.fromEntries(totals.map(({ name, total }) => [name, total]))
      ).toStrictEqual(
        Object.fromEntries(
          [...Map.groupBy(raw, (name) => name)].map(([name, { length }]) => [
            name,
            length,
          ])
        )
      );
      // Counted by hand: 15 + 1 without a name, 5, 8 + 1 without a name, 2.
      expect(["BiS", "Mob Type BiS", "Upgrade", "OS"].map(sum)).toStrictEqual([
        16, 5, 9, 2,
      ]);
    }
  );
});
