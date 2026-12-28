import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { excluded } from "#/db/excluded";
import { db } from "#/db/index.server";
import type { Transaction } from "#/db/lock.server";
import { lockWrites } from "#/db/lock.server";
import {
  auditLog,
  awardContenders,
  awardOverrides,
  awards,
  buttonLabels,
  raids,
  responseCategories,
  responseNames,
  settings,
} from "#/db/schema";
import { toNameKey } from "#/lib/name-key";

import type { ResponseDraft, ResponseUsage } from "./draft";
import {
  countUses,
  getDefaultDraft,
  responseDraftSchema,
  toDraft,
} from "./draft";
import type { ButtonLabel, PressedButton, ResponseValue } from "./resolve";
import { createButtonNamer, defaultTypeCode } from "./resolve";

type Source = Pick<Transaction, "select">;

const readValues = async (source: Source): Promise<ResponseValue[]> => {
  const values = await source
    .select()
    .from(responseCategories)
    .orderBy(asc(responseCategories.sortOrder));
  const names = await source
    .select()
    .from(responseNames)
    .orderBy(asc(responseNames.id));
  const byValue = Map.groupBy(names, ({ categoryId }) => categoryId);
  return values.map(({ color, countsAsLoot, id, name, visibleTo }) => ({
    color,
    countsAsLoot,
    id,
    name,
    names: (byValue.get(id) ?? []).map((row) => row.name),
    visibleTo,
  }));
};

const readLabels = async (source: Source): Promise<ButtonLabel[]> =>
  await source
    .select({
      label: buttonLabels.label,
      lootedBy: buttonLabels.lootedBy,
      raidDate: raids.raidDate,
      responseId: buttonLabels.responseId,
      typeCode: buttonLabels.typeCode,
    })
    .from(buttonLabels)
    .innerJoin(raids, eq(raids.id, buttonLabels.raidId));

/**
 * Learns what each master looter called their buttons, from awards that have
 * both a number and a name. Names set by an officer stay.
 */
export const refreshButtonLabels = async (tx: Transaction) => {
  await tx.delete(buttonLabels).where(eq(buttonLabels.source, "detected"));
  await tx.execute(sql`
    insert into ${buttonLabels} (raid_id, looted_by, type_code, response_id, label, source)
    select distinct on (raid_id, looted_by, type_code, response_id)
      raid_id, looted_by, type_code, response_id, label, 'detected'
    from (
      select
        raid_id,
        looted_by,
        coalesce(type_code, ${defaultTypeCode}) as type_code,
        response_id,
        trim(raw_response) as label,
        count(*) as uses
      from ${awards}
      where deleted_at is null
        and looted_by is not null
        and not is_award_reason
        and response_id ~ '^[0-9]+$'
        and lower(trim(raw_response)) not in ('', 'response')
      group by 1, 2, 3, 4, 5
    ) as used
    order by raid_id, looted_by, type_code, response_id, uses desc, label
    on conflict do nothing
  `);
};

const insertValues = async (
  tx: Transaction,
  values: (ResponseDraft["values"][number] & { sortOrder: number })[]
) =>
  values.length === 0
    ? []
    : await tx
        .insert(responseCategories)
        .values(
          values.map(({ color, countsAsLoot, name, sortOrder, visibleTo }) => ({
            color,
            countsAsLoot,
            name,
            sortOrder,
            visibleTo,
          }))
        )
        .returning({
          id: responseCategories.id,
          name: responseCategories.name,
        });

const insertNames = async (
  tx: Transaction,
  values: { id: number; names: string[] }[]
) => {
  const rows = values.flatMap(({ id, names }) =>
    names.map((name) => ({ categoryId: id, name, nameKey: toNameKey(name) }))
  );
  if (rows.length > 0) {
    await tx.insert(responseNames).values(rows);
  }
};

const fillFromConfig = async () => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const existing = await readValues(tx);
    if (existing.length > 0) {
      return;
    }
    const { values } = toDraft(getDefaultDraft([]));
    const saved = await insertValues(
      tx,
      values.map((value, sortOrder) => ({ ...value, sortOrder }))
    );
    const ids = new Map(saved.map(({ id, name }) => [name, id]));
    await insertNames(
      tx,
      values.flatMap(({ name, names }) => {
        const id = ids.get(name);
        return id === undefined ? [] : [{ id, names }];
      })
    );
    await refreshButtonLabels(tx);
  });
};

/** The guild's values and button names. Fills an empty database first. */
export const readResponses = async () => {
  let values = await readValues(db);
  if (values.length === 0) {
    await fillFromConfig();
    values = await readValues(db);
  }
  return { labels: await readLabels(db), values };
};

const winnerColumns = {
  correctedTo: awardOverrides.categoryId,
  isAwardReason: awards.isAwardReason,
  lootedBy: awards.lootedBy,
  raidDate: raids.raidDate,
  response: awards.rawResponse,
  responseId: awards.responseId,
  typeCode: awards.typeCode,
};

export interface UnnamedButton extends Pick<
  ButtonLabel,
  "responseId" | "typeCode"
> {
  count: number;
  /** Null when the export didn't say who looted the item. */
  lootedBy: string | null;
  raidDates: string[];
}

const groupUnnamed = (buttons: PressedButton[]): UnnamedButton[] => {
  const groups = Map.groupBy(buttons, ({ lootedBy, responseId, typeCode }) =>
    JSON.stringify([lootedBy, typeCode ?? defaultTypeCode, responseId])
  );
  return [...groups.values()].flatMap((group) => {
    const [first] = group;
    return first
      ? [
          {
            count: group.length,
            lootedBy: first.lootedBy,
            raidDates: [
              ...new Set(group.map(({ raidDate }) => raidDate)),
            ].toSorted(),
            responseId: first.responseId,
            typeCode: first.typeCode ?? defaultTypeCode,
          },
        ]
      : [];
  });
};

/** What the stored awards use, before it's turned into the guild's values. */
const readUsage = async (
  source: Source
): Promise<ResponseUsage & { unnamed: UnnamedButton[] }> => {
  const { nameButton, nameWinner } = createButtonNamer(
    await readLabels(source)
  );
  const winners = await source
    .select(winnerColumns)
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .leftJoin(awardOverrides, eq(awardOverrides.awardId, awards.id))
    .where(isNull(awards.deletedAt));
  const contenders = await source
    .select({
      lootedBy: awards.lootedBy,
      raidDate: raids.raidDate,
      responseId: awardContenders.rawResponseId,
      typeCode: awards.typeCode,
    })
    .from(awardContenders)
    .innerJoin(awards, eq(awards.id, awardContenders.awardId))
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .where(isNull(awards.deletedAt));

  const names = new Map<string, { count: number; name: string }>();
  const corrected = new Map<number, number>();
  const unnamed: PressedButton[] = contenders.filter(
    (button) => nameButton(button).status === "unnamed"
  );
  for (const winner of winners) {
    const named = nameWinner(winner);
    if (winner.correctedTo !== null) {
      corrected.set(
        winner.correctedTo,
        (corrected.get(winner.correctedTo) ?? 0) + 1
      );
    } else if (named.status === "named") {
      const key = toNameKey(named.name);
      const known = names.get(key);
      names.set(key, {
        count: (known?.count ?? 0) + 1,
        name: known?.name ?? named.name,
      });
    } else if (named.status === "unnamed" && !winner.isAwardReason) {
      unnamed.push(winner);
    }
  }
  return {
    corrected: [...corrected].map(([valueId, uses]) => ({
      count: uses,
      valueId,
    })),
    names: [...names.values()].toSorted((a, b) => b.count - a.count),
    unnamed: groupUnnamed(unnamed),
  };
};

const readVersion = async (source: Source) => {
  const [row] = await source
    .select({ version: settings.responsesVersion })
    .from(settings);
  return row?.version ?? 0;
};

/** Everything the settings page needs. */
export const readResponseSettings = async () => {
  // The version comes first: if someone saves in between, ours is outdated.
  const version = await readVersion(db);
  const { values } = await readResponses();
  const { unnamed, ...usage } = await readUsage(db);
  const named: NamedButton[] = await db
    .selectDistinct({
      label: buttonLabels.label,
      lootedBy: buttonLabels.lootedBy,
      responseId: buttonLabels.responseId,
      typeCode: buttonLabels.typeCode,
    })
    .from(buttonLabels)
    .where(eq(buttonLabels.source, "manual"));
  return { named, unnamed, usage, values, version };
};

const describeValue = ({
  color,
  countsAsLoot,
  name,
  names,
  visibleTo,
}: ResponseDraft["values"][number]) => ({
  color,
  countsAsLoot,
  name,
  names: names.toSorted((a, b) => a.localeCompare(b)),
  visibleTo,
});

const describeOrder = (values: ResponseValue[]) =>
  values.map(({ name }) => name).join(", ");

const logChanges = async (
  tx: Transaction,
  previous: ResponseValue[],
  current: ResponseValue[],
  draft: ResponseDraft,
  actor: string
) => {
  const before = new Map(previous.map((value) => [value.id, value]));
  const after = new Map(current.map((value) => [value.id, value]));
  const mergedInto = new Map(
    draft.merged.map(({ from, into }) => [from, into])
  );
  const ids = [...new Set([...before.keys(), ...after.keys()])];

  const rows = ids.flatMap((id) => {
    const [oldValue, newValue] = [before.get(id), after.get(id)];
    const [oldText, newText] = [oldValue, newValue].map(
      (value) => value && describeValue(value)
    );
    if (JSON.stringify(oldText) === JSON.stringify(newText)) {
      return [];
    }
    let action = oldValue ? "update" : "create";
    if (!newValue) {
      action = mergedInto.has(id) ? "merge" : "delete";
    }
    return [
      {
        action,
        actor,
        after:
          newText ?? (mergedInto.has(id) ? { into: mergedInto.get(id) } : null),
        before: oldText ?? null,
        entity: `response:${id}`,
      },
    ];
  });
  const isReordered = describeOrder(previous) !== describeOrder(current);
  if (rows.length === 0 && isReordered) {
    rows.push({
      action: "reorder",
      actor,
      after: { into: describeOrder(current) },
      before: null,
      entity: "responses",
    });
  }
  if (rows.length > 0) {
    await tx.insert(auditLog).values(rows);
  }
};

const checkRemoved = (
  removed: ResponseValue[],
  draft: ResponseDraft,
  uses: ReadonlyMap<number, number>
) => {
  const merged = new Set(draft.merged.map(({ from }) => from));
  const inUse = removed.find(
    ({ id }) => !merged.has(id) && (uses.get(id) ?? 0) > 0
  );
  if (inUse) {
    throw new Error(
      `“${inUse.name}” is still used by awards. Merge it into another value instead.`
    );
  }
};

const applyDraft = async (
  tx: Transaction,
  previous: ResponseValue[],
  draft: ResponseDraft,
  actor: string
) => {
  const values = draft.values.map((value, sortOrder) => ({
    ...value,
    sortOrder,
  }));
  const kept = values.flatMap((value) =>
    value.id === null ? [] : [{ ...value, id: value.id }]
  );
  const previousIds = previous.map(({ id }) => id);
  if (kept.some(({ id }) => !previousIds.includes(id))) {
    throw new Error("One of the values doesn't exist anymore.");
  }
  await tx
    .delete(responseNames)
    .where(inArray(responseNames.categoryId, previousIds));
  // Names are unique, so free them first. Otherwise two can't be swapped.
  await tx
    .update(responseCategories)
    .set({ name: sql`'~' || ${responseCategories.id}` })
    .where(inArray(responseCategories.id, previousIds));
  if (kept.length > 0) {
    await tx
      .insert(responseCategories)
      .overridingSystemValue()
      .values(kept.map(({ names: _names, ...value }) => value))
      .onConflictDoUpdate({
        set: {
          color: excluded(responseCategories.color),
          countsAsLoot: excluded(responseCategories.countsAsLoot),
          name: excluded(responseCategories.name),
          sortOrder: excluded(responseCategories.sortOrder),
          visibleTo: excluded(responseCategories.visibleTo),
        },
        target: responseCategories.id,
      });
  }
  const added = await insertValues(
    tx,
    values.filter(({ id }) => id === null)
  );
  const ids = new Map(
    [...kept, ...added].map(({ id, name }) => [toNameKey(name), id])
  );
  await insertNames(
    tx,
    values.flatMap(({ name, names }) => {
      const id = ids.get(toNameKey(name));
      return id === undefined ? [] : [{ id, names }];
    })
  );
  if (draft.merged.length > 0) {
    const cases = draft.merged.map(({ from, into }) => {
      const id = ids.get(toNameKey(into));
      if (id === undefined) {
        throw new Error(`There is no value called “${into}” to merge into.`);
      }
      return sql`when ${from}::int then ${id}::int`;
    });
    await tx
      .update(awardOverrides)
      .set({
        categoryId: sql`case ${awardOverrides.categoryId} ${sql.join(cases, sql` `)} end`,
      })
      .where(
        inArray(
          awardOverrides.categoryId,
          draft.merged.map(({ from }) => from)
        )
      );
  }
  const keptIds = new Set(kept.map(({ id }) => id));
  await tx.delete(responseCategories).where(
    inArray(
      responseCategories.id,
      previousIds.filter((id) => !keptIds.has(id))
    )
  );
  await logChanges(tx, previous, await readValues(tx), draft, actor);
};

export type SaveResult = "outdated" | "saved";

/** Runs `change` unless someone else saved since `version` was read. */
const changeResponses = async (
  version: number,
  change: (tx: Transaction, previous: ResponseValue[]) => Promise<void>
): Promise<SaveResult> =>
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    if ((await readVersion(tx)) !== version) {
      return "outdated";
    }
    await change(tx, await readValues(tx));
    await tx
      .insert(settings)
      .values({ responsesVersion: version + 1 })
      .onConflictDoUpdate({
        set: { responsesVersion: version + 1 },
        target: settings.id,
      });
    return "saved";
  });

export const saveResponses = async (
  draft: ResponseDraft,
  version: number,
  actor: string
) =>
  await changeResponses(version, async (tx, previous) => {
    const { unnamed: _unnamed, ...usage } = await readUsage(tx);
    const keptIds = new Set(draft.values.map(({ id }) => id));
    checkRemoved(
      previous.filter(({ id }) => !keptIds.has(id)),
      draft,
      countUses(previous, usage)
    );
    await applyDraft(tx, previous, draft, actor);
  });

/** Back to the config file. Names that aren't in it become unknown. */
export const resetResponses = async (version: number, actor: string) =>
  await changeResponses(version, async (tx, previous) => {
    const { corrected } = await readUsage(tx);
    const draft = responseDraftSchema.parse(toDraft(getDefaultDraft(previous)));
    const keptIds = new Set(draft.values.map(({ id }) => id));
    checkRemoved(
      previous.filter(({ id }) => !keptIds.has(id)),
      draft,
      new Map(corrected.map(({ count: uses, valueId }) => [valueId, uses]))
    );
    await applyDraft(tx, previous, draft, actor);
  });

/** A button that an officer named. */
export type NamedButton = Omit<ButtonLabel, "raidDate">;

export interface ButtonNameInput extends Omit<
  ButtonLabel,
  "label" | "raidDate"
> {
  /** Null takes back a name that was set before. */
  label: string | null;
}

/** Names a button on the dates where its name isn't known. */
export const setButtonName = async (
  { label, lootedBy, responseId, typeCode }: ButtonNameInput,
  actor: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const removed = await tx
      .delete(buttonLabels)
      .where(
        and(
          eq(buttonLabels.lootedBy, lootedBy),
          eq(buttonLabels.typeCode, typeCode),
          eq(buttonLabels.responseId, responseId),
          eq(buttonLabels.source, "manual")
        )
      )
      .returning({ label: buttonLabels.label });
    if (removed.length === 0 && label === null) {
      return;
    }
    await refreshButtonLabels(tx);
    if (label !== null) {
      const { unnamed } = await readUsage(tx);
      const raidDates = unnamed
        .filter(
          (button) =>
            button.lootedBy === lootedBy &&
            button.typeCode === typeCode &&
            button.responseId === responseId
        )
        .flatMap((button) => button.raidDates);
      const raidRows = await tx
        .select({ id: raids.id })
        .from(raids)
        .where(inArray(raids.raidDate, raidDates));
      if (raidRows.length === 0) {
        throw new Error("This button already has a name.");
      }
      await tx.insert(buttonLabels).values(
        raidRows.map(({ id }) => ({
          label,
          lootedBy,
          raidId: id,
          responseId,
          source: "manual" as const,
          typeCode,
        }))
      );
    }
    await tx.insert(auditLog).values({
      action: "name button",
      actor,
      after: { label },
      before: { label: removed[0]?.label ?? null },
      entity: `button:${lootedBy}:${typeCode}:${responseId}`,
    });
  });
};
