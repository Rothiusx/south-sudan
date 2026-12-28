import { count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";

import { db } from "#/db/index.server";
import type { Transaction } from "#/db/lock.server";
import { lockWrites } from "#/db/lock.server";
import {
  attendance,
  auditLog,
  awardContenders,
  awards,
  characters,
  raids,
} from "#/db/schema";
import { saveCharacters } from "#/lib/characters.server";
import { toNameKey } from "#/lib/name-key";

import type {
  Attendance,
  AttendanceEntry,
  DatePeople,
  LoggedRaid,
} from "./checklist";
import { buildChecklist, recentDates } from "./checklist";

/** A date only counts while it has loot, so not after undoing its import. */
export const hasLoot = () =>
  inArray(
    raids.id,
    db
      .selectDistinct({ id: awards.raidId })
      .from(awards)
      .where(isNull(awards.deletedAt))
  );

/** Everyone who won, wanted something or was ticked on these dates. */
const readPeople = async (raidIds: number[]): Promise<DatePeople[]> => {
  const columns = {
    name: characters.name,
    playerClass: characters.class,
    raidDate: raids.raidDate,
  };
  const winners = db
    .select(columns)
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .where(sql`${awards.deletedAt} is null and ${inArray(raids.id, raidIds)}`);
  const contenders = db
    .select(columns)
    .from(awardContenders)
    .innerJoin(awards, eq(awards.id, awardContenders.awardId))
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(characters, eq(characters.id, awardContenders.characterId))
    .where(sql`${awards.deletedAt} is null and ${inArray(raids.id, raidIds)}`);
  const ticked = db
    .select(columns)
    .from(attendance)
    .innerJoin(raids, eq(raids.id, attendance.raidId))
    .innerJoin(characters, eq(characters.id, attendance.characterId))
    .where(inArray(raids.id, raidIds));
  const rows = await union(winners, contenders, ticked);
  return [...Map.groupBy(rows, ({ raidDate }) => raidDate)].map(
    ([raidDate, people]) => ({
      people: people.map(({ name, playerClass }) => ({ name, playerClass })),
      raidDate,
    })
  );
};

/** One more than needed, because the date itself can be one of them. */
const readLatestRaidIds = async () => {
  const rows = await db
    .select({ id: raids.id })
    .from(raids)
    .where(hasLoot())
    .orderBy(desc(raids.raidDate))
    .limit(recentDates + 1);
  return rows.map(({ id }) => id);
};

/** What the import needs to offer a checklist for each new date. */
export const readAttendanceContext = async () => {
  const recorded = await db
    .selectDistinct({ raidDate: raids.raidDate })
    .from(attendance)
    .innerJoin(raids, eq(raids.id, attendance.raidId));
  return {
    recent: await readPeople(await readLatestRaidIds()),
    recordedDates: recorded.map(({ raidDate }) => raidDate),
  };
};

const countStatus = (status: AttendanceEntry["status"]) =>
  sql<number>`count(*) filter (where ${attendance.status} = ${status})`.mapWith(
    Number
  );

/** All dates with loot, newest first. No counts means not recorded. */
export const readAttendanceDates = async () =>
  await db
    .select({
      bench: countStatus("bench"),
      present: countStatus("present"),
      raidDate: raids.raidDate,
      total: count(attendance.characterId),
    })
    .from(raids)
    .leftJoin(attendance, eq(attendance.raidId, raids.id))
    .where(hasLoot())
    .groupBy(raids.id)
    .orderBy(desc(raids.raidDate));

const readEntries = async (
  source: Pick<Transaction, "select">,
  raidId: number
): Promise<AttendanceEntry[]> =>
  await source
    .select({ name: characters.name, status: attendance.status })
    .from(attendance)
    .innerJoin(characters, eq(characters.id, attendance.characterId))
    .where(eq(attendance.raidId, raidId))
    .orderBy(characters.name);

export const readChecklist = async (raidDate: string, logged: LoggedRaid) => {
  const [raid] = await db
    .select({ id: raids.id })
    .from(raids)
    .where(eq(raids.raidDate, raidDate));
  if (!raid) {
    return null;
  }
  const people = await readPeople([
    ...new Set([raid.id, ...(await readLatestRaidIds())]),
  ]);
  return {
    checklist: buildChecklist(raidDate, people, logged),
    entries: await readEntries(db, raid.id),
    raidDate,
  };
};

const describeEntries = (entries: AttendanceEntry[]) => {
  const getNames = (status: AttendanceEntry["status"]) =>
    entries.filter((entry) => entry.status === status).map(({ name }) => name);
  return { bench: getNames("bench"), present: getNames("present") };
};

/**
 * An import may only fill in dates without a checklist. Must run inside
 * `lockWrites`.
 */
export const writeAttendance = async (
  tx: Transaction,
  lists: Attendance[],
  actor: string,
  mode: "fill-in" | "replace"
) => {
  if (lists.length === 0) {
    return;
  }
  const raidRows = await tx
    .select()
    .from(raids)
    .where(
      inArray(
        raids.raidDate,
        lists.map(({ raidDate }) => raidDate)
      )
    );
  const people = lists.flatMap(({ entries }) =>
    entries.map(({ name }) => ({ name, playerClass: null }))
  );
  const characterIds =
    people.length === 0
      ? new Map<string, number>()
      : await saveCharacters(tx, people);
  const raidIds = raidRows.map(({ id }) => id);
  const storedRows = await tx
    .select({
      name: characters.name,
      raidId: attendance.raidId,
      status: attendance.status,
    })
    .from(attendance)
    .innerJoin(characters, eq(characters.id, attendance.characterId))
    .where(inArray(attendance.raidId, raidIds))
    .orderBy(characters.name);
  const stored = Map.groupBy(storedRows, ({ raidId }) => raidId);

  const written = raidRows.flatMap((raid) => {
    const list = lists.find(({ raidDate }) => raidDate === raid.raidDate);
    const before = stored.get(raid.id) ?? [];
    return list && (mode === "replace" || before.length === 0)
      ? [{ before, entries: list.entries, raid }]
      : [];
  });
  if (written.length === 0) {
    return;
  }
  await tx.delete(attendance).where(
    inArray(
      attendance.raidId,
      written.map(({ raid }) => raid.id)
    )
  );
  const rows = written.flatMap(({ entries, raid }) =>
    entries.flatMap(({ name, status }) => {
      const characterId = characterIds.get(toNameKey(name));
      return characterId === undefined
        ? []
        : [{ characterId, raidId: raid.id, status }];
    })
  );
  if (rows.length > 0) {
    await tx.insert(attendance).values(rows).onConflictDoNothing();
  }
  await tx.insert(auditLog).values(
    written.map(({ before, entries, raid }) => ({
      action: before.length === 0 ? "record" : "update",
      actor,
      after: describeEntries(entries),
      before: describeEntries(before),
      entity: `attendance:${raid.raidDate}`,
    }))
  );
};

/** Saves an edited checklist. An empty one means not recorded. */
export const saveChecklist = async (list: Attendance, actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    await writeAttendance(tx, [list], actor, "replace");
  });
};
