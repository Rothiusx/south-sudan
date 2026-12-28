import { existsSync, readFileSync } from "node:fs";

import { asc, desc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authSchema from "#/db/auth-schema";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema";
import type { Award } from "#/lib/import/award";
import {
  finishImport,
  saveAwards,
  startImport,
  undoImport,
} from "#/lib/import/import.server";
import { parseExport } from "#/lib/import/parse-export";
import { createAward } from "#/lib/import/test-awards";
import { readLoot } from "#/lib/loot/loot.server";
import { getPlayerTotals, getUncounted } from "#/lib/loot/totals";

import type { EditedResponses } from "./draft";
import {
  addValue,
  assignName,
  mergeValue,
  removeValue,
  startEditing,
  toDraft,
  updateValue,
} from "./draft";
import {
  readResponseSettings,
  readResponses,
  resetResponses,
  saveResponses,
  setButtonName,
} from "./responses.server";

vi.mock(import("#/db/index.server"));

const officer = "officer";

const runImport = async (awards: Award[]) => {
  const importId = await startImport("player_export", officer);
  await saveAwards(importId, awards, officer);
  await finishImport(
    { attendance: [], ignore: [], importId, remove: [], restore: [] },
    officer
  );
  return importId;
};

const startEdit = async () => {
  const { values, version } = await readResponseSettings();
  const keys = new Map(values.map(({ id, name }) => [name, `value-${id}`]));
  return {
    getKey: (name: string) => keys.get(name) ?? "",
    started: startEditing(values),
    version,
  };
};

/** Edits the current values and saves them, like an officer does. */
const edit = async (
  change: (
    edited: EditedResponses,
    getKey: (name: string) => string
  ) => EditedResponses
) => {
  const { getKey, started, version } = await startEdit();
  return await saveResponses(
    toDraft(change(started, getKey)),
    version,
    officer
  );
};

const readResponsesOf = async (role: "admin" | "member" | "officer") => {
  const { awards } = await readLoot(role);
  return awards.map(({ response }) => response);
};

const readAudit = async () =>
  await db.select().from(schema.auditLog).orderBy(asc(schema.auditLog.id));

const correct = async (value: string) => {
  const [award] = await db.select().from(schema.awards);
  const { values } = await readResponses();
  await db.insert(schema.awardOverrides).values({
    awardId: award?.id ?? 0,
    categoryId: values.find(({ name }) => name === value)?.id,
  });
};

const remove = async (value: string) =>
  await edit((edited, getKey) => removeValue(edited, getKey(value)));

const realExport = "player-export.txt";

const readReal = () => parseExport(readFileSync(realExport, "utf-8")).awards;

describe("responses", () => {
  beforeEach(async () => {
    await db.delete(schema.awards);
    await db.delete(schema.imports);
    await db.delete(schema.characters);
    await db.delete(schema.players);
    await db.delete(schema.raids);
    await db.delete(schema.buttonLabels);
    await db.delete(schema.items);
    await db.delete(schema.responseNames);
    await db.delete(schema.responseCategories);
    await db.delete(schema.settings);
    await db.delete(schema.auditLog);
    await db
      .insert(authSchema.user)
      .values({ email: "officer@example.com", id: officer, name: "Officer" })
      .onConflictDoNothing();
  });

  describe("values", () => {
    it("come from the config only when the database is empty", async () => {
      const { values } = await readResponses();

      expect(values.map(({ name }) => name)).toStrictEqual([
        "BiS",
        "Mob Type BiS",
        "Upgrade",
        "OS",
        "Disenchant",
      ]);

      await edit((edited, getKey) =>
        updateValue(edited, getKey("OS"), { name: "Offspec" })
      );
      const changed = await readResponses();

      expect(changed.values.map(({ name }) => name)).toContain("Offspec");
      expect(changed.values).toHaveLength(5);
    });

    it("are filled in once when two people open the page", async () => {
      await Promise.all([readResponses(), readResponses()]);

      await expect(db.$count(schema.responseCategories)).resolves.toBe(5);
    });

    it("update old awards when a name moves", async () => {
      await runImport([createAward(0, { response: "Minor Upgrade" })]);

      await expect(readResponsesOf("member")).resolves.toStrictEqual([
        "Upgrade",
      ]);

      await edit((edited, getKey) =>
        assignName(edited, getKey("OS"), "Minor Upgrade")
      );

      await expect(readResponsesOf("member")).resolves.toStrictEqual(["OS"]);
    });

    it("can swap names, change order and get a new one at once", async () => {
      await edit((edited, getKey) =>
        addValue(
          updateValue(
            updateValue(edited, getKey("OS"), { name: "Upgrade" }),
            getKey("Upgrade"),
            { name: "OS" }
          ),
          "Banking"
        )
      );
      const { values } = await readResponses();

      expect(values.map(({ name }) => name)).toStrictEqual([
        "BiS",
        "Mob Type BiS",
        "OS",
        "Upgrade",
        "Disenchant",
        "Banking",
      ]);
      expect(values[2]?.names).toStrictEqual(["Upgrade", "Minor Upgrade"]);
    });

    it("aren't overwritten when someone else saved first", async () => {
      const { getKey, started, version } = await startEdit();
      const draft = toDraft(
        updateValue(started, getKey("OS"), { name: "Late" })
      );

      await expect(
        edit((edited, key) => updateValue(edited, key("OS"), { name: "First" }))
      ).resolves.toBe("saved");

      await expect(saveResponses(draft, version, officer)).resolves.toBe(
        "outdated"
      );

      const { values } = await readResponses();

      expect(values.map(({ name }) => name)).toContain("First");
    });

    it("can't be deleted while in use", async () => {
      await runImport([createAward(0)]);

      await expect(remove("Upgrade")).rejects.toThrow("still used by awards");
      await expect(remove("OS")).resolves.toBe("saved");
    });

    it("take corrections along when merged", async () => {
      await runImport([createAward(0)]);
      await correct("BiS");

      await expect(readResponsesOf("member")).resolves.toStrictEqual(["BiS"]);

      await edit((edited, getKey) =>
        mergeValue(edited, getKey("BiS"), getKey("OS"))
      );

      await expect(readResponsesOf("member")).resolves.toStrictEqual(["OS"]);

      const { values } = await readResponses();

      expect(values).toHaveLength(4);
    });

    it("log who changed what", async () => {
      await edit((edited, getKey) =>
        assignName(edited, getKey("OS"), "Minor Upgrade")
      );

      await expect(readAudit()).resolves.toMatchObject([
        {
          action: "update",
          actor: officer,
          after: { names: ["Upgrade"] },
          before: { names: ["Minor Upgrade", "Upgrade"] },
        },
        {
          action: "update",
          after: {
            names: [
              "OS",
              "Offspec",
              "Offspec/Greed",
              "Button4",
              "Minor Upgrade",
            ].toSorted((a, b) => a.localeCompare(b)),
          },
          before: { name: "OS" },
        },
      ]);
    });

    it("go back to the config on a reset", async () => {
      const { values: before } = await readResponses();
      await edit((edited, getKey) =>
        addValue(
          updateValue(edited, getKey("OS"), { color: "#000000", names: [] }),
          "Banking"
        )
      );
      const { version } = await readResponseSettings();

      await expect(resetResponses(version, officer)).resolves.toBe("saved");

      const { values } = await readResponses();

      expect(values).toStrictEqual(before);
    });
  });

  describe("hidden values", () => {
    beforeEach(async () => {
      await runImport([
        createAward(0),
        createAward(1, { response: "Disenchant", responseId: "5" }),
        createAward(2, { response: "Pass", responseId: "PASS" }),
        createAward(3, { response: "Greed", responseId: "4" }),
      ]);
    });

    it("only reach officers", async () => {
      await expect(readResponsesOf("officer")).resolves.toStrictEqual([
        "Greed",
        "No request",
        "Disenchant",
        "Upgrade",
      ]);

      const loot = await readLoot("member");

      expect(loot.awards.map(({ response }) => response)).toStrictEqual([
        "Greed",
        "Upgrade",
      ]);
      expect(JSON.stringify(loot)).not.toContain("Disenchant");
    });

    it("reach members after the setting changes", async () => {
      await edit((edited, getKey) =>
        updateValue(edited, getKey("Disenchant"), { visibleTo: "members" })
      );
      const loot = await readLoot("member");

      expect(loot.awards.map(({ response }) => response)).toContain(
        "Disenchant"
      );
      expect(getPlayerTotals(loot)).toMatchObject([{ total: 1 }]);
    });
  });

  describe("button names", () => {
    const looter = "Aldren Voss";
    const placeholder = createAward(1, {
      response: "Response",
      responseId: "4",
    });
    const button = { lootedBy: looter, responseId: "4", typeCode: "default" };

    it("are learned from awards of the same master looter", async () => {
      await runImport([
        placeholder,
        createAward(2, { response: "Offspec", responseId: "4" }),
        createAward(3, {
          lootedBy: "Mira Kestrel",
          response: "Response",
          responseId: "4",
        }),
      ]);

      await expect(readResponsesOf("member")).resolves.toStrictEqual([
        "Button 4 (unknown)",
        "OS",
        "OS",
      ]);
    });

    it("aren't learned from placeholders, award reasons or undone imports", async () => {
      await runImport([
        placeholder,
        createAward(2, {
          isAwardReason: true,
          response: "Banking",
          responseId: "4",
        }),
      ]);
      const importId = await runImport([
        createAward(3, { response: "Offspec", responseId: "4" }),
      ]);
      await undoImport(importId, officer);

      await expect(db.$count(schema.buttonLabels)).resolves.toBe(0);
    });

    it("can be set and taken back by an officer", async () => {
      await runImport([placeholder]);
      await setButtonName({ ...button, label: "Super BiS" }, officer);

      await expect(readResponsesOf("member")).resolves.toStrictEqual(["BiS"]);

      // A later import doesn't replace it.
      await runImport([
        createAward(2, { response: "Offspec", responseId: "4" }),
      ]);

      await expect(readResponsesOf("member")).resolves.toStrictEqual([
        "OS",
        "BiS",
      ]);

      await expect(readResponseSettings()).resolves.toMatchObject({
        named: [{ ...button, label: "Super BiS" }],
        unnamed: [],
      });

      await setButtonName({ ...button, label: null }, officer);

      await expect(readResponsesOf("member")).resolves.toStrictEqual([
        "OS",
        "OS",
      ]);

      const [entry] = await db
        .select()
        .from(schema.auditLog)
        .where(eq(schema.auditLog.action, "name button"))
        .orderBy(desc(schema.auditLog.id));

      expect(entry).toMatchObject({
        after: { label: null },
        before: { label: "Super BiS" },
      });
    });

    it("are asked for when only a contender pressed the button", async () => {
      await runImport([
        createAward(0, {
          contenders: [
            {
              ilvl: null,
              name: "Tomáš Dvořák",
              note: null,
              playerClass: "WARRIOR",
              responseId: "4",
              roll: null,
              votes: 0,
            },
          ],
        }),
      ]);
      const { unnamed } = await readResponseSettings();

      expect(unnamed).toStrictEqual([
        { ...button, count: 1, raidDates: ["2026-12-16"] },
      ]);
    });
  });

  // Real guild data, which isn't in the repo. Numbers are from PLAN.md, appendix A.
  describe.skipIf(!existsSync(realExport))("the real export", () => {
    it("gives the totals from the plan", async () => {
      await runImport(
        readReal().filter(({ instanceSize }) => instanceSize !== 10)
      );
      const officerLoot = await readLoot("officer");
      const memberLoot = await readLoot("member");
      const counted = Map.groupBy(
        officerLoot.awards.filter(({ countsAsLoot }) => countsAsLoot),
        ({ response }) => response
      );

      expect(
        [officerLoot, memberLoot].map(({ awards }) => awards.length)
      ).toStrictEqual([80, 65]);
      expect(
        Object.fromEntries(
          [...counted].map(([key, { length }]) => [key, length])
        )
      ).toStrictEqual({ BiS: 35, "Mob Type BiS": 5, OS: 12, Upgrade: 13 });
      expect(Object.fromEntries(getUncounted(officerLoot))).toStrictEqual({
        Disenchant: 13,
        "No request": 2,
      });
    });

    it("has no unknown names", async () => {
      await runImport(readReal());
      const loot = await readLoot("officer");

      expect(loot.awards).toHaveLength(108);
      expect(
        loot.awards.filter(
          ({ status }) => status === "unknown" || status === "unnamed"
        )
      ).toStrictEqual([]);
    });

    it("names the placeholders and tells the looters apart", async () => {
      const awards = readReal();
      await runImport(awards);
      const { awards: loot } = await readLoot("officer");
      const placeholders = await db
        .select({ id: schema.awards.id })
        .from(schema.awards)
        .where(eq(schema.awards.rawResponse, "Response"));
      const ids = new Set(placeholders.map(({ id }) => id));

      expect(
        loot
          .filter(({ id }) => ids.has(id))
          .map(({ response }) => response)
          .toSorted()
      ).toStrictEqual(["BiS", "BiS", "Mob Type BiS", "Upgrade"]);

      const { labels } = await readResponses();
      const second = labels.filter(
        ({ responseId, typeCode }) =>
          responseId === "2" && typeCode === "default"
      );

      expect(new Set(second.map(({ lootedBy }) => lootedBy)).size).toBe(2);
      expect(
        new Set(second.map(({ label }) => label.toLowerCase()))
      ).toStrictEqual(new Set(["mob type bis", "offspec/greed"]));
    });
  });
});
