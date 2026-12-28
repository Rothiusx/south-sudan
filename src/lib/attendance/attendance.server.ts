import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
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
  instances,
  raids,
} from "#/db/schema";
import { saveCharacters } from "#/lib/characters.server";
import { toNameKey } from "#/lib/name-key";
import { nameRaids, serializeRaid } from "#/lib/raid";

import type {
  Attendance,
  AttendanceEntry,
  ImportedAttendance,
  LoggedRaid,
  RaidPeople,
} from "./checklist";
import { buildChecklist, recentDates } from "./checklist";

type Source = Pick<Transaction, "select">;

export const raidKeyColumns = {
  instance: instances.name,
  instanceSize: instances.size,
  lootedBy: raids.lootedBy,
  raidDate: raids.raidDate,
};

/** A raid only counts while it has loot, so not after undoing its import. */
export const hasLoot = () =>
  inArray(
    raids.id,
    db
      .selectDistinct({ id: awards.raidId })
      .from(awards)
      .where(isNull(awards.deletedAt))
  );

/** Newest night first, and the last raid of a night before the others. */
export const newestRaids = [
  desc(raids.raidDate),
  sql`(select max(${awards.awardedAt}) from ${awards} where ${awards.raidId} = ${raids.id}) desc`,
];

/** Everyone who won, wanted something or was ticked in these raids. */
const readPeople = async (raidIds: number[]): Promise<RaidPeople[]> => {
  const columns = {
    ...raidKeyColumns,
    name: characters.name,
    playerClass: characters.class,
  };
  const winners = db
    .select(columns)
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .where(and(isNull(awards.deletedAt), inArray(raids.id, raidIds)));
  const contenders = db
    .select(columns)
    .from(awardContenders)
    .innerJoin(awards, eq(awards.id, awardContenders.awardId))
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .innerJoin(characters, eq(characters.id, awardContenders.characterId))
    .where(and(isNull(awards.deletedAt), inArray(raids.id, raidIds)));
  const ticked = db
    .select(columns)
    .from(attendance)
    .innerJoin(raids, eq(raids.id, attendance.raidId))
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .innerJoin(characters, eq(characters.id, attendance.characterId))
    .where(inArray(raids.id, raidIds));
  const rows = await union(winners, contenders, ticked);
  return [...Map.groupBy(rows, serializeRaid).values()].flatMap((group) => {
    const people = group.map(({ name, playerClass }) => ({
      name,
      playerClass,
    }));
    return group
      .slice(0, 1)
      .map(({ name: _name, playerClass: _playerClass, ...raid }) => ({
        people,
        raid,
      }));
  });
};

/** All raids of the last dates. One date more than needed can be the raid's. */
const readRecentRaidIds = async () => {
  const dates = db
    .select({ raidDate: raids.raidDate })
    .from(raids)
    .where(hasLoot())
    .groupBy(raids.raidDate)
    .orderBy(desc(raids.raidDate))
    .limit(recentDates + 1);
  const rows = await db
    .select({ id: raids.id })
    .from(raids)
    .where(and(hasLoot(), inArray(raids.raidDate, dates)));
  return rows.map(({ id }) => id);
};

/** What the import needs to offer a checklist for each new raid. */
export const readAttendanceContext = async () => {
  const recordedIds = db
    .select({ id: attendance.raidId })
    .from(attendance)
    .groupBy(attendance.raidId);
  const recordedRaids = await db
    .select(raidKeyColumns)
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .where(
      or(
        inArray(raids.id, recordedIds),
        inArray(raids.mergedIntoId, recordedIds)
      )
    );
  return { recent: await readPeople(await readRecentRaidIds()), recordedRaids };
};

const countStatus = (status: AttendanceEntry["status"]) =>
  sql<number>`count(*) filter (where ${attendance.status} = ${status})`.mapWith(
    Number
  );

/** All raids with loot, newest first. No counts means not recorded. */
export const readAttendanceRaids = async () =>
  nameRaids(
    await db
      .select({
        ...raidKeyColumns,
        bench: countStatus("bench"),
        id: raids.id,
        present: countStatus("present"),
        total: count(attendance.characterId),
      })
      .from(raids)
      .innerJoin(instances, eq(instances.id, raids.instanceId))
      .leftJoin(attendance, eq(attendance.raidId, raids.id))
      .where(hasLoot())
      .groupBy(raids.id, instances.id)
      .orderBy(...newestRaids)
  );

/** Who is ticked, by raid. */
const readEntries = async (source: Source, raidIds: number[]) => {
  const rows = await source
    .select({
      name: characters.name,
      raidId: attendance.raidId,
      status: attendance.status,
    })
    .from(attendance)
    .innerJoin(characters, eq(characters.id, attendance.characterId))
    .where(inArray(attendance.raidId, raidIds))
    .orderBy(characters.name);
  return new Map(
    [...Map.groupBy(rows, ({ raidId }) => raidId)].map(([raidId, group]) => [
      raidId,
      group.map(({ name, status }): AttendanceEntry => ({ name, status })),
    ])
  );
};

export const readRaid = async (source: Source, raidId: number) => {
  const [raid] = await source
    .select({
      ...raidKeyColumns,
      id: raids.id,
      instanceId: raids.instanceId,
      mergedIntoId: raids.mergedIntoId,
    })
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .where(eq(raids.id, raidId));
  return raid;
};

export type StoredRaid = NonNullable<Awaited<ReturnType<typeof readRaid>>>;

/** The other groups in the same instance that night. */
const readOtherGroups = async (source: Source, raid: StoredRaid) =>
  await source
    .select({ ...raidKeyColumns, id: raids.id })
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .where(
      and(
        hasLoot(),
        eq(raids.raidDate, raid.raidDate),
        eq(raids.instanceId, raid.instanceId),
        ne(raids.id, raid.id)
      )
    )
    .orderBy(raids.id);

export const readChecklist = async (raid: StoredRaid, logged: LoggedRaid) => {
  const [sameNight, recent, groups, merged] = await Promise.all([
    db
      .select({ id: raids.id })
      .from(raids)
      .where(and(hasLoot(), eq(raids.raidDate, raid.raidDate))),
    readRecentRaidIds(),
    readOtherGroups(db, raid),
    db
      .select({ id: raids.id, lootedBy: raids.lootedBy })
      .from(raids)
      .where(eq(raids.mergedIntoId, raid.id))
      .orderBy(raids.id),
  ]);
  const people = await readPeople([
    ...new Set([raid.id, ...sameNight.map(({ id }) => id), ...recent]),
  ]);
  const entries = await readEntries(db, [
    raid.id,
    ...groups.map(({ id }) => id),
  ]);
  const [named] = nameRaids([raid, ...groups]);
  return {
    checklist: buildChecklist(raid, people, logged),
    entries: entries.get(raid.id) ?? [],
    /** Nobody can be in two of them, so ticking someone here moves them. */
    groups: groups.map(({ id, lootedBy }) => ({
      id,
      lootedBy,
      names: (entries.get(id) ?? []).map(({ name }) => name),
    })),
    merged,
    raid: {
      id: raid.id,
      name: named?.name ?? raid.instance,
      raidDate: raid.raidDate,
    },
  };
};

const describeEntries = (entries: AttendanceEntry[]) => {
  const getNames = (status: AttendanceEntry["status"]) =>
    entries.filter((entry) => entry.status === status).map(({ name }) => name);
  return { bench: getNames("bench"), present: getNames("present") };
};

const describeRaid = ({
  instance,
  lootedBy,
  raidDate,
}: Pick<StoredRaid, "instance" | "lootedBy" | "raidDate">) =>
  [`${raidDate} ${instance}`, lootedBy]
    .filter((part) => part !== "")
    .join(", ");

/** Replaces the checklists of these raids. */
const writeAttendance = async (
  tx: Transaction,
  lists: Attendance[],
  actor: string
) => {
  if (lists.length === 0) {
    return;
  }
  const raidIds = lists.map(({ raidId }) => raidId);
  const people = lists.flatMap(({ entries }) =>
    entries.map(({ name, playerClass = null }) => ({ name, playerClass }))
  );
  const characterIds =
    people.length === 0
      ? new Map<string, number>()
      : await saveCharacters(tx, people);
  const raidRows = await tx
    .select({ ...raidKeyColumns, id: raids.id })
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .where(inArray(raids.id, raidIds));
  const stored = await readEntries(tx, raidIds);

  await tx.delete(attendance).where(inArray(attendance.raidId, raidIds));
  const rows = lists.flatMap(({ entries, raidId }) =>
    entries.flatMap(({ name, status }) => {
      const characterId = characterIds.get(toNameKey(name));
      return characterId === undefined ? [] : [{ characterId, raidId, status }];
    })
  );
  if (rows.length > 0) {
    await tx.insert(attendance).values(rows).onConflictDoNothing();
  }
  await tx.insert(auditLog).values(
    raidRows.map((raid) => {
      const before = stored.get(raid.id) ?? [];
      const list = lists.find(({ raidId }) => raidId === raid.id);
      return {
        action: before.length === 0 ? "record" : "update",
        actor,
        after: describeEntries(list?.entries ?? []),
        before: describeEntries(before),
        entity: `attendance:${describeRaid(raid)}`,
      };
    })
  );
};

/**
 * An import only fills in raids without a checklist. Must run inside
 * `lockWrites`.
 */
export const importAttendance = async (
  tx: Transaction,
  lists: ImportedAttendance[],
  actor: string
) => {
  const raidRows = await tx
    .select({
      ...raidKeyColumns,
      id: sql<number>`coalesce(${raids.mergedIntoId}, ${raids.id})`,
    })
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .where(
      inArray(
        raids.raidDate,
        lists.map(({ raid }) => raid.raidDate)
      )
    );
  const raidIds = new Map(
    raidRows.map(({ id, ...raid }) => [serializeRaid(raid), id])
  );
  const recorded = await readEntries(
    tx,
    raidRows.map(({ id }) => id)
  );
  // Raids that an officer merged share one checklist.
  const byRaid = Map.groupBy(lists, ({ raid }) =>
    raidIds.get(serializeRaid(raid))
  );
  await writeAttendance(
    tx,
    [...byRaid].flatMap(([raidId, group]) =>
      raidId === undefined || recorded.has(raidId)
        ? []
        : [{ entries: group.flatMap(({ entries }) => entries), raidId }]
    ),
    actor
  );
};

/**
 * Saves an edited checklist. An empty one means not recorded. Whoever is in it
 * leaves the other groups of that night.
 */
export const saveChecklist = async (
  { entries, raidId }: Attendance,
  actor: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const raid = await readRaid(tx, raidId);
    if (!raid || raid.mergedIntoId !== null) {
      throw new Error(
        "This raid was merged into another one. Reload the page."
      );
    }
    const names = new Set(entries.map(({ name }) => toNameKey(name)));
    const groups = await readOtherGroups(tx, raid);
    const others = await readEntries(
      tx,
      groups.map(({ id }) => id)
    );
    const left = [...others].flatMap(([id, before]) => {
      const staying = before.filter(({ name }) => !names.has(toNameKey(name)));
      return staying.length === before.length
        ? []
        : [{ entries: staying, raidId: id }];
    });
    await writeAttendance(tx, [{ entries, raidId }, ...left], actor);
  });
};

/** An officer says that two groups were one raid with a new loot master. */
export const mergeRaid = async (
  { intoId, raidId }: { intoId: number; raidId: number },
  actor: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const raid = await readRaid(tx, raidId);
    const into = await readRaid(tx, intoId);
    if (
      !raid ||
      !into ||
      raid.id === into.id ||
      raid.mergedIntoId !== null ||
      into.mergedIntoId !== null ||
      raid.raidDate !== into.raidDate ||
      raid.instanceId !== into.instanceId
    ) {
      throw new Error("These raids can't be merged. Reload the page.");
    }
    await tx
      .update(awards)
      .set({ raidId: into.id })
      .where(eq(awards.raidId, raid.id));
    await tx
      .update(raids)
      .set({ mergedIntoId: into.id })
      .where(or(eq(raids.id, raid.id), eq(raids.mergedIntoId, raid.id)));
    const people = await tx
      .delete(attendance)
      .where(eq(attendance.raidId, raid.id))
      .returning();
    if (people.length > 0) {
      await tx
        .insert(attendance)
        .values(people.map((person) => ({ ...person, raidId: into.id })))
        .onConflictDoNothing();
    }
    await tx.insert(auditLog).values({
      action: "merge",
      actor,
      after: { into: describeRaid(into) },
      entity: `raid:${describeRaid(raid)}`,
    });
  });
};

/** Takes a merge back. Who was there stays with the raid it was merged into. */
export const splitRaid = async (raidId: number, actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const [raid] = await tx
      .update(raids)
      .set({ mergedIntoId: null })
      .where(and(eq(raids.id, raidId), isNotNull(raids.mergedIntoId)))
      .returning();
    const own = await readRaid(tx, raidId);
    if (!raid || !own) {
      throw new Error("This raid is already on its own. Reload the page.");
    }
    const sameNight = tx
      .select({ id: raids.id })
      .from(raids)
      .where(eq(raids.raidDate, raid.raidDate));
    await tx
      .update(awards)
      .set({ raidId })
      .where(
        and(
          inArray(awards.raidId, sameNight),
          eq(awards.instanceId, raid.instanceId),
          eq(sql`coalesce(${awards.lootedBy}, '')`, raid.lootedBy)
        )
      );
    await tx.insert(auditLog).values({
      action: "split",
      actor,
      entity: `raid:${describeRaid(own)}`,
    });
  });
};
