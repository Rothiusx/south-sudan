import { and, asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authSchema from "#/db/auth-schema";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema";
import { readAuditLog } from "#/lib/audit/audit.server";
import type { Award } from "#/lib/import/award";
import { getRaidKey } from "#/lib/import/award";
import {
  deletePermanently,
  finishImport,
  readRemovedAwards,
  saveAwards,
  startImport,
  undoImport,
} from "#/lib/import/import.server";
import { createAward } from "#/lib/import/test-awards";
import { readLoot, readPlayer } from "#/lib/loot/loot.server";
import { getPlayerTotals } from "#/lib/loot/totals";
import {
  linkCharacter,
  readPlayers,
  setMainCharacter,
  unlinkCharacter,
} from "#/lib/players/players.server";

import {
  mergeRaid,
  readAttendanceContext,
  readAttendanceRaids,
  readChecklist,
  readRaid,
  saveChecklist,
  splitRaid,
} from "./attendance.server";
import type { AttendanceEntry } from "./checklist";
import { addClasses, buildChecklist } from "./checklist";

vi.mock(import("#/db/index.server"));

const officer = "officer";
const raidDate = "2026-12-16";
const off = { status: "off" as const };

const present = (...names: string[]): AttendanceEntry[] =>
  names.map((name) => ({ name, status: "present" }));

const runImport = async (awards: Award[], entries: AttendanceEntry[] = []) => {
  const importId = await startImport("player_export", officer);
  await saveAwards(importId, awards, officer);
  await finishImport(
    {
      attendance: entries.length > 0 ? [{ entries, raid }] : [],
      ignore: [],
      importId,
      remove: [],
      restore: [],
    },
    officer
  );
  return importId;
};

const awards = [
  createAward(0, { player: "Mira Kestrel" }),
  createAward(1, { player: "Mira Kestrel" }),
  createAward(2, { player: "Tiny Kestrel", playerClass: "MAGE" }),
  createAward(3, { player: "Aldren Voss" }),
];

const raid = getRaidKey(createAward(0));

const getRaidId = async (lootedBy = "Aldren Voss", date = raidDate) => {
  const [row] = await db
    .select({ id: schema.raids.id })
    .from(schema.raids)
    .where(
      and(eq(schema.raids.lootedBy, lootedBy), eq(schema.raids.raidDate, date))
    );
  return row?.id ?? 0;
};

const getChecklist = async (raidId: number) => {
  const stored = await readRaid(db, raidId);
  return stored ? await readChecklist(stored, off) : null;
};

const getCharacterId = async (name: string) => {
  const [row] = await db
    .select({ id: schema.characters.id })
    .from(schema.characters)
    .where(eq(schema.characters.name, name));
  return row?.id ?? 0;
};

const getClass = async (name: string) => {
  const [row] = await db
    .select({ playerClass: schema.characters.class })
    .from(schema.characters)
    .where(eq(schema.characters.name, name));
  return row?.playerClass;
};

const getPlayerId = async (name: string) => {
  const [row] = await db
    .select({ id: schema.characters.playerId })
    .from(schema.characters)
    .where(eq(schema.characters.name, name));
  return row?.id ?? 0;
};

const link = async (alt: string, main: string) => {
  await linkCharacter(
    {
      characterId: await getCharacterId(alt),
      playerId: await getPlayerId(main),
    },
    officer
  );
};

const getTotals = async () => {
  const totals = getPlayerTotals(await readLoot("member"));
  return totals
    .map(({ attended, characters, name, total }) => ({
      attended,
      characters: characters.map((character) => [
        character.name,
        character.total,
      ]),
      name,
      total,
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
};

const readEntries = async () => {
  const checklist = await getChecklist(await getRaidId());
  return checklist?.entries;
};

const getRaids = async () => {
  const raids = await readAttendanceRaids();
  return raids.map(({ name, total }) => [name, total]);
};

describe("alts and attendance", () => {
  beforeEach(async () => {
    await db.delete(schema.awards);
    await db.delete(schema.imports);
    await db.delete(schema.attendance);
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

  describe("linking", () => {
    it("combines the row, keeps characters apart, and can be undone", async () => {
      await runImport(awards, present("Mira Kestrel", "Tiny Kestrel"));
      const before = await getTotals();
      await link("Tiny Kestrel", "Mira Kestrel");

      await expect(getTotals()).resolves.toStrictEqual([
        { attended: 0, characters: [], name: "Aldren Voss", total: 1 },
        {
          attended: 1,
          characters: [
            ["Mira Kestrel", 2],
            ["Tiny Kestrel", 1],
          ],
          name: "Mira Kestrel",
          total: 3,
        },
      ]);

      await unlinkCharacter(await getCharacterId("Tiny Kestrel"), officer);

      await expect(getTotals()).resolves.toStrictEqual(before);
    });

    it("names the player after the main", async () => {
      await runImport(awards);
      await link("Tiny Kestrel", "Mira Kestrel");
      await setMainCharacter(await getCharacterId("Tiny Kestrel"), officer);

      await expect(readPlayers()).resolves.toMatchObject([
        { name: "Aldren Voss" },
        {
          characters: [
            { isMain: false, name: "Mira Kestrel" },
            { isMain: true, name: "Tiny Kestrel" },
          ],
          name: "Tiny Kestrel",
        },
      ]);

      // The one that stays takes over when the main leaves.
      await unlinkCharacter(await getCharacterId("Tiny Kestrel"), officer);
      const players = await readPlayers();

      expect(players.map(({ name }) => name)).toStrictEqual([
        "Aldren Voss",
        "Mira Kestrel",
        "Tiny Kestrel",
      ]);
    });

    it("stays after importing again, leaves no empty players and is logged", async () => {
      await runImport(awards);
      await link("Tiny Kestrel", "Mira Kestrel");
      await runImport([createAward(9, { player: "Tiny Kestrel" })]);

      await expect(db.$count(schema.players)).resolves.toBe(2);
      await expect(getTotals()).resolves.toMatchObject([
        {},
        { name: "Mira Kestrel", total: 4 },
      ]);
      await expect(readAuditLog()).resolves.toMatchObject({
        entries: [
          {
            action: "link",
            changes: [
              { field: "characters", from: "none", to: "Tiny Kestrel" },
            ],
            name: "Mira Kestrel",
          },
        ],
      });
    });

    it("ignores linking to the same player or unlinking a single one", async () => {
      await runImport(awards);
      await link("Mira Kestrel", "Mira Kestrel");
      await unlinkCharacter(await getCharacterId("Aldren Voss"), officer);

      await expect(db.$count(schema.players)).resolves.toBe(3);
      await expect(db.$count(schema.auditLog)).resolves.toBe(0);
    });
  });

  describe("checklists", () => {
    it("aren't changed by importing again", async () => {
      await runImport(awards, [
        { name: "Mira Kestrel", status: "bench" },
        ...present("Quiet Passer"),
      ]);
      await runImport(
        [createAward(9)],
        present("Aldren Voss", "Mira Kestrel", "Tiny Kestrel")
      );

      await expect(readEntries()).resolves.toStrictEqual([
        { name: "Mira Kestrel", status: "bench" },
        { name: "Quiet Passer", status: "present" },
      ]);
    });

    it("stay one raid when two officers import the same night", async () => {
      const [first, second] = await Promise.all([
        startImport("player_export", officer),
        startImport("json", officer),
      ]);
      await Promise.all(
        [first, second].map(async (importId) => {
          await saveAwards(importId, awards, officer);
        })
      );
      await Promise.all(
        [first, second].map(async (importId) => {
          await finishImport(
            {
              attendance: [{ entries: present("Mira Kestrel"), raid }],
              ignore: [],
              importId,
              remove: [],
              restore: [],
            },
            officer
          );
        })
      );

      await expect(db.$count(schema.raids)).resolves.toBe(1);
      await expect(db.$count(schema.awards)).resolves.toBe(4);
      await expect(readEntries()).resolves.toHaveLength(1);
    });

    it("can be edited and emptied, which is logged", async () => {
      await runImport(awards, present("Mira Kestrel", "Aldren Voss"));
      await saveChecklist(
        {
          entries: present("Mira Kestrel", "Tiny Kestrel"),
          raidId: await getRaidId(),
        },
        officer
      );

      await expect(readAuditLog()).resolves.toMatchObject({
        entries: [
          {
            action: "update",
            changes: [
              { field: "present", from: "Aldren Voss", to: "Tiny Kestrel" },
            ],
          },
          { action: "record" },
        ],
      });

      const raidId = await getRaidId();
      await saveChecklist({ entries: [], raidId }, officer);

      await expect(readAttendanceRaids()).resolves.toStrictEqual([
        {
          ...raid,
          bench: 0,
          id: raidId,
          name: "Example Raid",
          present: 0,
          total: 0,
        },
      ]);
    });

    it("offer who was there recently and give new names a class later", async () => {
      await runImport(awards, present("Quiet Passer"));
      await runImport([
        createAward(24 * 60, { player: "Quiet Passer", playerClass: "DRUID" }),
      ]);
      const nextRaid = await getRaidId("Aldren Voss", "2026-12-17");
      const checklist = await getChecklist(nextRaid);

      expect(checklist).toMatchObject({
        checklist: {
          appeared: [{ name: "Quiet Passer", playerClass: "DRUID" }],
          others: [
            { name: "Aldren Voss" },
            { name: "Mira Kestrel" },
            { name: "Tiny Kestrel" },
          ],
        },
        entries: [],
      });
      await expect(readAttendanceContext()).resolves.toMatchObject({
        recordedRaids: [raid],
      });
    });

    it("take a class from the logs, also for someone stored without one", async () => {
      await runImport(awards, present("Quiet Healer"));

      await expect(getClass("Quiet Healer")).resolves.toBeNull();

      const checklist = buildChecklist(raid, [], {
        present: [{ name: "quiet healer", playerClass: "DRUID" }],
        status: "found",
        strangers: [],
      });
      const raidId = await getRaidId();
      await saveChecklist(
        { entries: addClasses(present("Quiet Healer"), checklist), raidId },
        officer
      );

      await expect(getClass("Quiet Healer")).resolves.toBe("DRUID");

      // Saving without one doesn't take it away.
      await saveChecklist(
        { entries: present("Quiet Healer"), raidId },
        officer
      );

      await expect(getClass("Quiet Healer")).resolves.toBe("DRUID");
    });

    it("don't count while the raid has no loot", async () => {
      const importId = await runImport(awards, present("Mira Kestrel"));
      await undoImport(importId, officer);

      await expect(readAttendanceRaids()).resolves.toStrictEqual([]);
      await expect(readLoot("member")).resolves.toMatchObject({ raids: [] });
    });

    it("show people without loot, and bench as attended", async () => {
      await runImport(awards, [{ name: "Quiet Passer", status: "bench" }]);

      await expect(getTotals()).resolves.toContainEqual({
        attended: 1,
        characters: [],
        name: "Quiet Passer",
        total: 0,
      });
      await expect(
        readPlayer("member", await getPlayerId("Quiet Passer"))
      ).resolves.toMatchObject({ raids: [{ raidDate, status: "bench" }] });
      await expect(
        readPlayer("member", await getPlayerId("Mira Kestrel"))
      ).resolves.toMatchObject({ raids: [{ status: "absent" }] });
    });
  });

  describe("two groups on one night", () => {
    const secondLooter = "Tiny Kestrel";
    const both = [
      ...awards.slice(0, 2),
      createAward(2, { lootedBy: secondLooter, player: secondLooter }),
    ];

    it("have their own checklist, and nobody is in both", async () => {
      await runImport(both, present("Mira Kestrel", "Quiet Passer"));
      const raidId = await getRaidId(secondLooter);
      await saveChecklist(
        { entries: present(secondLooter, "Quiet Passer"), raidId },
        officer
      );

      await expect(getRaids()).resolves.toStrictEqual([
        ["Example Raid, Tiny Kestrel’s group", 2],
        ["Example Raid, Aldren Voss’s group", 1],
      ]);
      await expect(getChecklist(raidId)).resolves.toMatchObject({
        groups: [{ lootedBy: "Aldren Voss", names: ["Mira Kestrel"] }],
      });
      await expect(
        readPlayer("member", await getPlayerId("Mira Kestrel"))
      ).resolves.toMatchObject({
        raids: [
          { name: "Example Raid, Aldren Voss’s group", status: "present" },
        ],
      });
      // Both moves are logged: into one raid, and out of the other.
      await expect(db.$count(schema.auditLog)).resolves.toBe(3);
    });

    it("can be merged, also for later imports, and split again", async () => {
      await runImport(both, present("Mira Kestrel"));
      const [raidId, intoId] = [
        await getRaidId(secondLooter),
        await getRaidId(),
      ];
      await saveChecklist({ entries: present(secondLooter), raidId }, officer);
      await mergeRaid({ intoId, raidId }, officer);
      await runImport([createAward(9, { lootedBy: secondLooter })]);

      await expect(getRaids()).resolves.toStrictEqual([["Example Raid", 2]]);
      await expect(
        db.$count(schema.awards, eq(schema.awards.raidId, intoId))
      ).resolves.toBe(4);
      await expect(
        saveChecklist({ entries: [], raidId }, officer)
      ).rejects.toThrow("was merged");

      await splitRaid(raidId, officer);

      await expect(getRaids()).resolves.toStrictEqual([
        ["Example Raid, Tiny Kestrel’s group", 0],
        ["Example Raid, Aldren Voss’s group", 2],
      ]);
      await expect(
        db.$count(schema.awards, eq(schema.awards.raidId, raidId))
      ).resolves.toBe(2);
    });

    it("can't be merged across dates", async () => {
      await runImport([awards[0] ?? createAward(0), createAward(24 * 60)]);

      await expect(
        mergeRaid(
          {
            intoId: await getRaidId(),
            raidId: await getRaidId("Aldren Voss", "2026-12-17"),
          },
          officer
        )
      ).rejects.toThrow("can't be merged");
    });
  });

  it("deletes only removed awards permanently", async () => {
    const importId = await runImport(awards.slice(0, 2));
    await undoImport(importId, officer);
    await runImport(awards.slice(2));
    const rows = await db
      .select({ id: schema.awards.id })
      .from(schema.awards)
      .orderBy(asc(schema.awards.id));

    await expect(readRemovedAwards()).resolves.toHaveLength(2);

    await deletePermanently(
      rows.map(({ id }) => id),
      officer
    );

    await expect(readRemovedAwards()).resolves.toStrictEqual([]);
    await expect(db.$count(schema.awards)).resolves.toBe(2);
    await expect(readAuditLog()).resolves.toMatchObject({
      entries: [
        { action: "delete permanently" },
        {
          action: "delete permanently",
          name: "Emberforged Greatblade to Mira Kestrel",
        },
        { action: "undo" },
      ],
    });
  });
});
