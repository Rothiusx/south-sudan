import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authSchema from "#/db/auth-schema";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema";

import type { Award, ExportFormat } from "./award";
import { getRaidDate } from "./award";
import {
  finishImport,
  readAwardsOnDates,
  readKnown,
  removeByHand,
  restoreRemoved,
  saveAwards,
  startImport,
  undoImport,
} from "./import.server";
import { buildPreview } from "./preview";
import { createAward } from "./test-awards";

vi.mock(import("#/db/index.server"));

const officer = "officer";
const date = "2026-12-16";

const readPreview = async (awards: Award[], format: ExportFormat) =>
  buildPreview(
    { awards, format, unreadable: 0 },
    {
      ...(await readKnown()),
      stored: await readAwardsOnDates([
        ...new Set(awards.map(({ sourceId }) => getRaidDate(sourceId))),
      ]),
    },
    { dates: new Set([date]), includeSmall: false }
  );

/** Imports with everything ticked by default, like confirming the preview. */
const runImport = async (
  awards: Award[],
  format: ExportFormat = "player_export",
  restore: string[] = []
) => {
  const preview = await readPreview(awards, format);
  const importId = await startImport(format, officer);
  await saveAwards(
    importId,
    [...preview.new, ...preview.changed.map(({ award }) => award)],
    officer
  );
  const counts = await finishImport(
    {
      attendance: [],
      ignore: preview.ignore,
      importId,
      remove: preview.missing
        .filter(({ looksLikeReaward }) => looksLikeReaward)
        .map(({ stored }) => stored.sourceId),
      restore,
    },
    officer
  );
  return { counts, importId };
};

const toJson = ({
  contenders: _contenders,
  typeCode: _typeCode,
  ...award
}: Award): Award => ({
  ...award,
  equipLoc: "Two-Hand",
  replaced1: "[Old Sword]",
  subType: "Swords",
});

const contested = createAward(0, {
  contenders: [
    {
      ilvl: 60.5,
      name: "Tomáš Dvořák",
      note: "pls",
      playerClass: "WARRIOR",
      responseId: "1",
      roll: 12,
      votes: 1,
    },
  ],
  replaced1: "|cffa335ee|Hitem:900010::::::::60:::::|h[Old Sword]|h|r",
});

const activeIds = async () => {
  const stored = await readAwardsOnDates([date]);
  return stored
    .filter(({ removedBy }) => removedBy === null)
    .map(({ sourceId }) => sourceId)
    .toSorted();
};

describe("import", () => {
  beforeEach(async () => {
    await db.delete(schema.awards);
    await db.delete(schema.imports);
    await db.delete(schema.ignoredAwards);
    await db.delete(schema.characters);
    await db.delete(schema.players);
    await db.delete(schema.raids);
    await db.delete(schema.buttonLabels);
    await db.delete(schema.items);
    await db.delete(schema.auditLog);
    await db
      .insert(authSchema.user)
      .values({ email: "officer@example.com", id: officer, name: "Officer" })
      .onConflictDoNothing();
  });

  it("changes nothing the second time", async () => {
    const awards = [contested, createAward(1, { itemId: 900_002 })];
    const first = await runImport(awards);

    expect(first.counts).toMatchObject({ changed: 0, new: 2 });

    const before = await readAwardsOnDates([date]);
    const second = await runImport(awards);

    expect(Object.values(second.counts)).toStrictEqual([0, 0, 0, 0, 0, 0]);
    await expect(readAwardsOnDates([date])).resolves.toStrictEqual(before);
  });

  it("gives winners and contenders their own player", async () => {
    await runImport([contested]);
    const characters = await db.query.characters.findMany();

    expect(
      characters.map(({ class: className, nameKey }) => [nameKey, className])
    ).toStrictEqual(
      expect.arrayContaining([
        ["mira kestrel", "PALADIN"],
        ["tomáš dvořák", "WARRIOR"],
      ])
    );
    expect(new Set(characters.map(({ playerId }) => playerId)).size).toBe(2);
  });

  it("keeps contenders and item IDs when JSON comes later", async () => {
    await runImport([contested]);
    const { counts } = await runImport([toJson(contested)], "json");

    // Only the item type and slot were missing.
    expect(counts).toMatchObject({ changed: 1, new: 0 });

    const [stored] = await readAwardsOnDates([date]);

    expect(stored).toMatchObject({
      contenders: contested.contenders,
      equipLoc: "Two-Hand",
      replaced1: contested.replaced1,
      subType: "Swords",
      typeCode: "default",
    });

    const again = await readPreview([toJson(contested)], "json");

    expect(again.unchanged).toBe(1);
  });

  it("fills in contenders when a Player Export comes later", async () => {
    await runImport([toJson(contested)], "json");
    const [before] = await readAwardsOnDates([date]);

    expect(before?.contenders).toBeNull();

    await runImport([contested]);
    const [after] = await readAwardsOnDates([date]);

    expect(after).toMatchObject({
      contenders: contested.contenders,
      replaced1: contested.replaced1,
      subType: "Swords",
    });
  });

  it("removes a re-awarded item and can restore it", async () => {
    const old = createAward(0);
    const replacement = createAward(5, { player: "Tomáš Dvořák" });
    await runImport([old]);
    const { counts } = await runImport([replacement]);

    expect(counts).toMatchObject({ new: 1, removed: 1 });
    await expect(activeIds()).resolves.toStrictEqual([replacement.sourceId]);

    // An export that still has it doesn't bring it back by itself.
    await runImport([old, replacement]);

    await expect(activeIds()).resolves.toStrictEqual([replacement.sourceId]);

    await runImport([replacement], "player_export", [old.sourceId]);

    await expect(activeIds()).resolves.toStrictEqual([
      old.sourceId,
      replacement.sourceId,
    ]);
  });

  it("keeps an award removed by hand until it's restored", async () => {
    const [first, second] = [createAward(0), createAward(1)];
    await runImport([first, second]);
    const award = await db.query.awards.findFirst({
      where: eq(schema.awards.sourceId, second.sourceId),
    });
    const id = award?.id ?? 0;
    await removeByHand(id, officer);
    await runImport([first, second]);

    await expect(activeIds()).resolves.toStrictEqual([first.sourceId]);
    await expect(removeByHand(id, officer)).rejects.toThrow(
      "doesn't exist anymore"
    );

    await restoreRemoved([id], officer);
    const entries = await db.query.auditLog.findMany();

    await expect(activeIds()).resolves.toHaveLength(2);
    expect(entries.map(({ action }) => action)).toStrictEqual([
      "remove",
      "restore",
    ]);
  });

  it("removes nothing when an export has only part of a night", async () => {
    await runImport([createAward(0), createAward(1, { itemId: 900_002 })]);
    const { counts } = await runImport([createAward(0)]);

    expect(counts.removed).toBe(0);
    await expect(activeIds()).resolves.toHaveLength(2);
  });

  it("doesn't overwrite an award whose item differs", async () => {
    await runImport([createAward(0)]);
    const importId = await startImport("player_export", officer);
    await saveAwards(importId, [createAward(0, { itemId: 1 })], officer);
    const [stored] = await readAwardsOnDates([date]);

    expect(stored?.itemId).toBe(900_001);
  });

  it("ends up with one date when two officers import at once", async () => {
    const ids = await Promise.all([
      startImport("player_export", officer),
      startImport("json", officer),
    ]);
    await Promise.all(
      ids.map(async (id) => {
        await saveAwards(id, [contested, createAward(1)], officer);
      })
    );

    await expect(db.query.raids.findMany()).resolves.toHaveLength(1);
    await expect(activeIds()).resolves.toHaveLength(2);
  });

  it("undoes an import and can import it again", async () => {
    const old = createAward(0);
    await runImport([old]);
    const { importId } = await runImport([createAward(5)]);
    await undoImport(importId, officer);

    await expect(activeIds()).resolves.toStrictEqual([old.sourceId]);
    await expect(undoImport(importId, officer)).rejects.toThrow(
      "already undone"
    );

    const log = await db.query.auditLog.findMany({
      where: eq(schema.auditLog.entity, `import:${importId}`),
    });

    expect(log).toHaveLength(1);

    const { counts } = await runImport([createAward(5)]);

    expect(counts).toMatchObject({ new: 1, removed: 1 });
  });

  it("remembers awards from dates that weren't ticked", async () => {
    const pug = createAward(24 * 60);
    await runImport([createAward(0), pug]);
    const { ignored } = await readKnown();

    expect(ignored).toStrictEqual([pug.sourceId]);
  });

  it("removes a double award in the import that adds it", async () => {
    const double = [createAward(0), createAward(1)];
    const importId = await startImport("player_export", officer);
    await saveAwards(importId, double, officer);
    await finishImport(
      {
        attendance: [],
        ignore: [],
        importId,
        remove: double.slice(1).map(({ sourceId }) => sourceId),
        restore: [],
      },
      officer
    );

    await expect(activeIds()).resolves.toStrictEqual([double[0]?.sourceId]);

    const again = await readPreview(double, "player_export");

    expect(again).toMatchObject({ new: [], repeated: [], unchanged: 1 });

    await undoImport(importId, officer);

    await expect(activeIds()).resolves.toStrictEqual([]);
  });

  it("refuses to add to someone else's or a finished import", async () => {
    const { importId } = await runImport([createAward(0)]);

    await expect(
      saveAwards(importId, [createAward(1)], officer)
    ).rejects.toThrow("already finished");

    const other = await startImport("json", officer);

    await expect(
      saveAwards(other, [createAward(1)], "someone-else")
    ).rejects.toThrow("isn't yours");
  });
});
