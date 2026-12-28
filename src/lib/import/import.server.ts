import type { SQL } from "drizzle-orm";
import {
  and,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sql,
} from "drizzle-orm";

import { user } from "#/db/auth-schema";
import { excluded } from "#/db/excluded";
import { db } from "#/db/index.server";
import type { Transaction } from "#/db/lock.server";
import { lockWrites } from "#/db/lock.server";
import {
  auditLog,
  awardContenders,
  awards,
  characters,
  ignoredAwards,
  imports,
  instances,
  items,
  raids,
} from "#/db/schema";
import { importAttendance } from "#/lib/attendance/attendance.server";
import type { ImportedAttendance } from "#/lib/attendance/checklist";
import { saveCharacters } from "#/lib/characters.server";
import { toNameKey } from "#/lib/name-key";
import { serializeRaid } from "#/lib/raid";
import {
  readResponses,
  refreshButtonLabels,
} from "#/lib/responses/responses.server";

import type { Award, Contender, ExportFormat } from "./award";
import { getAwardedAt, getRaidKey } from "./award";
import type { ChangedField, StoredAward } from "./changes";
import { getChanges } from "./changes";

const importCounts = {
  changed: 0,
  conflicts: 0,
  ignored: 0,
  new: 0,
  removed: 0,
  restored: 0,
};
export type ImportCounts = typeof importCounts;

const readStoredAwards = async (
  source: Pick<Transaction, "select">,
  where: SQL | undefined
): Promise<StoredAward[]> => {
  const rows = await source
    .select({
      award: getTableColumns(awards),
      instance: instances,
      item: items,
      player: characters,
      raidDate: raids.raidDate,
    })
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(instances, eq(instances.id, awards.instanceId))
    .innerJoin(items, eq(items.itemId, awards.itemId))
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .where(where);
  const contenderRows = await source
    .select({
      awardId: awardContenders.awardId,
      ilvl: awardContenders.ilvl,
      name: characters.name,
      note: awardContenders.note,
      playerClass: characters.class,
      responseId: awardContenders.rawResponseId,
      roll: awardContenders.roll,
      votes: awardContenders.votes,
    })
    .from(awardContenders)
    .innerJoin(awards, eq(awards.id, awardContenders.awardId))
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(characters, eq(characters.id, awardContenders.characterId))
    .where(where);
  const contenders = Map.groupBy(contenderRows, ({ awardId }) => awardId);

  return rows.map(({ award, instance, item, player, raidDate }) => ({
    boss: award.recordedBoss,
    contenders: award.contendersRecorded
      ? (contenders.get(award.id) ?? []).map(({ awardId: _, ...rest }) => rest)
      : null,
    equipLoc: item.equipLoc,
    instance: instance.name,
    instanceSize: instance.size,
    isAwardReason: award.isAwardReason,
    itemId: award.itemId,
    itemName: item.name,
    lootedBy: award.lootedBy,
    note: award.note,
    player: player.name,
    playerClass: player.class,
    raidDate,
    removedBy: getRemovedBy(award),
    replaced1: award.replaced1,
    replaced2: award.replaced2,
    response: award.rawResponse,
    responseId: award.responseId,
    sourceId: award.sourceId,
    subType: item.subType,
    typeCode: award.typeCode,
    votes: award.votes,
  }));
};

const getRemovedBy = ({
  deletedAt,
  removedByImportId,
}: typeof awards.$inferSelect): StoredAward["removedBy"] => {
  if (deletedAt === null) {
    return null;
  }
  return removedByImportId === null ? "undo" : "import";
};

export const readAwardsOnDates = async (dates: string[]) =>
  await readStoredAwards(db, inArray(raids.raidDate, dates));

export const readKnown = async () => {
  const [{ values }, ignored, known] = await Promise.all([
    readResponses(),
    db.select().from(ignoredAwards),
    db.select({ nameKey: characters.nameKey }).from(characters),
  ]);
  return {
    ignored: ignored.map(({ sourceId }) => sourceId),
    knownNameKeys: known.map(({ nameKey }) => nameKey),
    responseNames: values.flatMap(({ names }) => names),
    uncountedNames: values
      .filter(({ countsAsLoot }) => !countsAsLoot)
      .flatMap(({ names }) => names),
  };
};

const uniqueBy = <T>(values: T[], getKey: (value: T) => string) => [
  ...new Map(values.map((value) => [getKey(value), value])).values(),
];

const getId = <Key>(ids: Map<Key, number>, key: Key) => {
  const id = ids.get(key);
  if (id === undefined) {
    throw new Error(`Missing row for ${String(key)}`);
  }
  return id;
};

const toInstanceKey = (name: string, size: number) => `${name}-${size}`;

const saveInstances = async (tx: Transaction, batch: Award[]) => {
  const rows = await tx
    .insert(instances)
    .values(
      uniqueBy(batch, ({ instance, instanceSize }) =>
        toInstanceKey(instance, instanceSize)
      ).map(({ difficultyId, instance, instanceSize, mapId }) => ({
        difficultyId,
        mapId,
        name: instance,
        size: instanceSize,
      }))
    )
    .onConflictDoUpdate({
      set: {
        difficultyId: sql`coalesce(${instances.difficultyId}, ${excluded(instances.difficultyId)})`,
        mapId: sql`coalesce(${instances.mapId}, ${excluded(instances.mapId)})`,
      },
      target: [instances.name, instances.size],
    })
    .returning();
  return new Map(
    rows.map(({ id, name, size }) => [toInstanceKey(name, size), id])
  );
};

/** Returns IDs by raid key. A merged raid has the ID of the one it's in. */
const saveRaids = async (
  tx: Transaction,
  batch: Award[],
  instanceIds: Map<string, number>
) => {
  const keys = uniqueBy(batch.map(getRaidKey), serializeRaid).map((key) => ({
    ...key,
    instanceId: getId(
      instanceIds,
      toInstanceKey(key.instance, key.instanceSize)
    ),
  }));
  await tx
    .insert(raids)
    .values(
      keys.map(({ instanceId, lootedBy, raidDate }) => ({
        instanceId,
        lootedBy,
        raidDate,
      }))
    )
    .onConflictDoNothing();
  const rows = await tx
    .select()
    .from(raids)
    .where(
      inArray(
        raids.raidDate,
        keys.map(({ raidDate }) => raidDate)
      )
    );
  return new Map(
    keys.flatMap((key) => {
      const raid = rows.find(
        ({ instanceId, lootedBy, raidDate }) =>
          instanceId === key.instanceId &&
          lootedBy === key.lootedBy &&
          raidDate === key.raidDate
      );
      return raid
        ? [[serializeRaid(key), raid.mergedIntoId ?? raid.id] as const]
        : [];
    })
  );
};

const saveItems = async (tx: Transaction, batch: Award[]) => {
  await tx
    .insert(items)
    .values(
      uniqueBy(batch, ({ itemId }) => String(itemId)).map(
        ({ equipLoc, itemId, itemName, subType }) => ({
          equipLoc,
          itemId,
          name: itemName,
          subType,
        })
      )
    )
    .onConflictDoUpdate({
      set: {
        equipLoc: sql`coalesce(${items.equipLoc}, ${excluded(items.equipLoc)})`,
        subType: sql`coalesce(${items.subType}, ${excluded(items.subType)})`,
      },
      target: items.itemId,
    });
};

const saveContenders = async (
  tx: Transaction,
  batch: { awardId: number; contenders: Contender[] }[],
  characterIds: Map<string, number>
) => {
  if (batch.length === 0) {
    return;
  }
  await tx.delete(awardContenders).where(
    inArray(
      awardContenders.awardId,
      batch.map(({ awardId }) => awardId)
    )
  );
  const rows = batch.flatMap(({ awardId, contenders }) =>
    contenders.map(({ ilvl, name, note, responseId, roll, votes }) => ({
      awardId,
      characterId: getId(characterIds, toNameKey(name)),
      ilvl,
      note,
      rawResponseId: responseId,
      roll,
      votes,
    }))
  );
  if (rows.length > 0) {
    await tx.insert(awardContenders).values(rows).onConflictDoNothing();
  }
};

interface PendingAward {
  award: Award;
  changed: Set<ChangedField>;
  stored: StoredAward | undefined;
}

const saveAwardRows = async (
  tx: Transaction,
  pending: PendingAward[],
  importId: number
) => {
  const batch = pending.map(({ award }) => award);
  const instanceIds = await saveInstances(tx, batch);
  const raidIds = await saveRaids(tx, batch, instanceIds);
  await saveItems(tx, batch);
  const characterIds = await saveCharacters(
    tx,
    batch.flatMap(({ contenders, player, playerClass }) => [
      ...(contenders ?? []),
      { name: player, playerClass },
    ])
  );

  const rows = pending.map(({ award, changed, stored }) => {
    // Keeps the stored value unless this export has a newer one.
    const pick = <Field extends ChangedField>(field: Field) =>
      stored && !changed.has(field) ? stored[field] : award[field];
    return {
      awardedAt: getAwardedAt(award.sourceId),
      characterId: getId(characterIds, toNameKey(award.player)),
      contendersRecorded: (pick("contenders") ?? null) !== null,
      importId,
      instanceId: getId(
        instanceIds,
        toInstanceKey(award.instance, award.instanceSize)
      ),
      isAwardReason: award.isAwardReason,
      itemId: award.itemId,
      lootedBy: award.lootedBy,
      note: award.note,
      raidId: getId(raidIds, serializeRaid(getRaidKey(award))),
      rawResponse: award.response,
      recordedBoss: award.boss,
      replaced1: pick("replaced1"),
      replaced2: pick("replaced2"),
      responseId: award.responseId,
      sourceId: award.sourceId,
      typeCode: pick("typeCode"),
      votes: pick("votes"),
    };
  });
  const saved = await tx
    .insert(awards)
    .values(rows)
    .onConflictDoUpdate({
      set: {
        characterId: excluded(awards.characterId),
        contendersRecorded: excluded(awards.contendersRecorded),
        deletedAt: null,
        // An award that comes back now belongs to this import.
        importId: sql`case when ${awards.deletedAt} is null then ${awards.importId} else ${excluded(awards.importId)} end`,
        instanceId: excluded(awards.instanceId),
        isAwardReason: excluded(awards.isAwardReason),
        lootedBy: excluded(awards.lootedBy),
        note: excluded(awards.note),
        raidId: excluded(awards.raidId),
        rawResponse: excluded(awards.rawResponse),
        recordedBoss: excluded(awards.recordedBoss),
        replaced1: excluded(awards.replaced1),
        replaced2: excluded(awards.replaced2),
        responseId: excluded(awards.responseId),
        typeCode: excluded(awards.typeCode),
        votes: excluded(awards.votes),
      },
      target: awards.sourceId,
    })
    .returning({ id: awards.id, sourceId: awards.sourceId });

  const awardIds = new Map(saved.map(({ id, sourceId }) => [sourceId, id]));
  await saveContenders(
    tx,
    batch.flatMap(({ contenders, sourceId }) =>
      contenders ? [{ awardId: getId(awardIds, sourceId), contenders }] : []
    ),
    characterIds
  );
  await tx.delete(ignoredAwards).where(
    inArray(
      ignoredAwards.sourceId,
      batch.map(({ sourceId }) => sourceId)
    )
  );
};

export const startImport = async (format: ExportFormat, userId: string) => {
  const [row] = await db
    .insert(imports)
    .values({
      counts: importCounts,
      createdBy: userId,
      format,
      status: "pending",
    })
    .returning({ id: imports.id });
  if (!row) {
    throw new Error("The import wasn't created.");
  }
  return row.id;
};

const readPendingCounts = async (
  tx: Transaction,
  importId: number,
  userId: string
) => {
  const [row] = await tx
    .select({ counts: imports.counts })
    .from(imports)
    .where(
      and(
        eq(imports.id, importId),
        eq(imports.createdBy, userId),
        eq(imports.status, "pending")
      )
    );
  if (!row) {
    throw new Error("This import is already finished or isn't yours.");
  }
  return { ...importCounts, ...row.counts };
};

/** Adds and updates a batch. Awards that are the same stay untouched. */
export const saveAwards = async (
  importId: number,
  batch: Award[],
  userId: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const counts = await readPendingCounts(tx, importId, userId);
    const incoming = uniqueBy(batch, ({ sourceId }) => sourceId);
    const storedAwards = await readStoredAwards(
      tx,
      inArray(
        awards.sourceId,
        incoming.map(({ sourceId }) => sourceId)
      )
    );
    const storedById = new Map(
      storedAwards.map((stored) => [stored.sourceId, stored])
    );

    const pending: PendingAward[] = [];
    for (const award of incoming) {
      const stored = storedById.get(award.sourceId);
      const changes = stored ? getChanges(stored, award) : [];
      const isNew = !stored || stored.removedBy === "undo";
      if (stored && stored.itemId !== award.itemId) {
        counts.conflicts += 1;
      } else if (
        stored?.removedBy !== "import" &&
        (isNew || changes.length > 0)
      ) {
        counts[isNew ? "new" : "changed"] += 1;
        pending.push({
          award,
          changed: new Set(changes.map(({ field }) => field)),
          stored,
        });
      }
    }
    if (pending.length > 0) {
      await saveAwardRows(tx, pending, importId);
    }
    await tx.update(imports).set({ counts }).where(eq(imports.id, importId));
  });
};

export interface FinishImportInput {
  attendance: ImportedAttendance[];
  ignore: string[];
  importId: number;
  remove: string[];
  restore: string[];
}

export const finishImport = async (
  { attendance, ignore, importId, remove, restore }: FinishImportInput,
  userId: string
): Promise<ImportCounts> =>
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const counts = await readPendingCounts(tx, importId, userId);
    const removed = await tx
      .update(awards)
      .set({ deletedAt: new Date(), removedByImportId: importId })
      .where(and(inArray(awards.sourceId, remove), isNull(awards.deletedAt)))
      .returning({ id: awards.id });
    const restored = await tx
      .update(awards)
      .set({ deletedAt: null, importId, removedByImportId: null })
      .where(
        and(
          inArray(awards.sourceId, restore),
          notInArray(awards.sourceId, remove),
          isNotNull(awards.deletedAt)
        )
      )
      .returning({ id: awards.id });
    if (ignore.length > 0) {
      await tx
        .insert(ignoredAwards)
        .values(ignore.map((sourceId) => ({ sourceId })))
        .onConflictDoNothing();
    }
    await importAttendance(tx, attendance, userId);
    await refreshButtonLabels(tx);
    const total = {
      ...counts,
      ignored: ignore.length,
      removed: removed.length,
      restored: restored.length,
    };
    await tx
      .update(imports)
      .set({ counts: total, status: "completed" })
      .where(eq(imports.id, importId));
    return total;
  });

/**
 * Removes the awards an import added and brings back the ones it removed.
 * Values it changed on other awards stay as they are.
 */
export const undoImport = async (importId: number, userId: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const [undone] = await tx
      .update(imports)
      .set({ status: "undone" })
      .where(
        and(
          eq(imports.id, importId),
          inArray(imports.status, ["pending", "completed"])
        )
      )
      .returning();
    if (!undone) {
      throw new Error("This import is already undone.");
    }
    await tx
      .update(awards)
      .set({ deletedAt: null, removedByImportId: null })
      .where(eq(awards.removedByImportId, importId));
    await tx
      .update(awards)
      .set({ deletedAt: new Date(), removedByImportId: null })
      .where(eq(awards.importId, importId));
    await refreshButtonLabels(tx);
    await tx.insert(auditLog).values({
      action: "undo",
      actor: userId,
      before: undone.counts,
      entity: `import:${importId}`,
    });
  });
};

export const readRecentImports = async () =>
  await db
    .select({
      counts: imports.counts,
      createdAt: imports.createdAt,
      createdBy: user.name,
      format: imports.format,
      id: imports.id,
      status: imports.status,
    })
    .from(imports)
    .leftJoin(user, eq(user.id, imports.createdBy))
    .orderBy(desc(imports.id))
    .limit(10);

/**
 * Counts as removed by the import that added it, so importing it again doesn't
 * bring it back.
 */
export const removeByHand = async (awardId: number, actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const removed = await tx
      .update(awards)
      .set({ deletedAt: new Date(), removedByImportId: awards.importId })
      .where(and(eq(awards.id, awardId), isNull(awards.deletedAt)))
      .returning({ id: awards.id });
    if (removed.length === 0) {
      throw new Error("This award doesn't exist anymore.");
    }
    await refreshButtonLabels(tx);
    await tx
      .insert(auditLog)
      .values({ action: "remove", actor, entity: `award:${awardId}` });
  });
};

export const restoreRemoved = async (awardIds: number[], actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const restored = await tx
      .update(awards)
      .set({ deletedAt: null, removedByImportId: null })
      .where(and(inArray(awards.id, awardIds), isNotNull(awards.deletedAt)))
      .returning({ id: awards.id });
    if (restored.length === 0) {
      return;
    }
    await refreshButtonLabels(tx);
    await tx.insert(auditLog).values(
      restored.map(({ id }) => ({
        action: "restore",
        actor,
        entity: `award:${id}`,
      }))
    );
  });
};

/** Removed by an import or by hand, or gone by undoing an import. */
export const readRemovedAwards = async () =>
  await db
    .select({
      id: awards.id,
      itemName: items.name,
      player: characters.name,
      response: awards.rawResponse,
      sourceId: awards.sourceId,
    })
    .from(awards)
    .innerJoin(items, eq(items.itemId, awards.itemId))
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .where(isNotNull(awards.deletedAt))
    .orderBy(desc(awards.awardedAt), desc(awards.id));

export const deletePermanently = async (awardIds: number[], actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const doomed = await tx
      .select({
        id: awards.id,
        item: items.name,
        player: characters.name,
        response: awards.rawResponse,
        sourceId: awards.sourceId,
      })
      .from(awards)
      .innerJoin(items, eq(items.itemId, awards.itemId))
      .innerJoin(characters, eq(characters.id, awards.characterId))
      .where(and(inArray(awards.id, awardIds), isNotNull(awards.deletedAt)));
    if (doomed.length === 0) {
      return;
    }
    await tx.delete(awards).where(
      inArray(
        awards.id,
        doomed.map(({ id }) => id)
      )
    );
    await tx.insert(auditLog).values(
      doomed.map(({ id, item, player, response, sourceId }) => ({
        action: "delete permanently",
        actor,
        before: { name: `${item} to ${player}`, response, sourceId },
        entity: `award:${id}`,
      }))
    );
  });
};
