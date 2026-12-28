import { toNameKey } from "#/lib/name-key";
import { nameRaids, serializeRaid } from "#/lib/raid";
import { isButtonNumber, isPlaceholder } from "#/lib/responses/resolve";

import type { Award } from "./award";
import { getAwardedAt, getRaidDate, getRaidKey } from "./award";
import type { Change, StoredAward } from "./changes";
import { getChanges } from "./changes";
import type { ParsedExport } from "./parse-export";

/** 10-man loot is decided on the spot, so it's left out by default. */
const smallestRaid = 20;

export interface ImportContext {
  /** Source IDs from dates that were left out of an earlier import. */
  ignored: string[];
  knownNameKeys: string[];
  /** Button names that belong to one of the guild's responses. */
  responseNames: string[];
  stored: StoredAward[];
  /** Button names that don't count as loot, such as Disenchant. */
  uncountedNames: string[];
}

export interface DateGroup {
  count: number;
  /** Left out of an earlier import, so not ticked by default. */
  ignored: boolean;
  raidDate: string;
  raids: string[];
}

const isLargeEnough = (award: Award, includeSmall: boolean) =>
  includeSmall || award.instanceSize >= smallestRaid;

export const countSmall = ({ awards }: ParsedExport) =>
  awards.filter((award) => !isLargeEnough(award, false)).length;

export const groupByDate = (
  { awards }: ParsedExport,
  context: ImportContext,
  includeSmall: boolean
): DateGroup[] => {
  const ignored = new Set(context.ignored);
  const storedDates = new Set(context.stored.map(({ raidDate }) => raidDate));
  const byDate = Map.groupBy(
    awards.filter((award) => isLargeEnough(award, includeSmall)),
    ({ sourceId }) => getRaidDate(sourceId)
  );
  return [...byDate]
    .map(([raidDate, group]) => ({
      count: group.length,
      ignored:
        !storedDates.has(raidDate) &&
        group.some(({ sourceId }) => ignored.has(sourceId)),
      raidDate,
      raids: nameRaids([
        ...new Map(
          group.map((award) => [
            serializeRaid(getRaidKey(award)),
            getRaidKey(award),
          ])
        ).values(),
      ]).map(({ name }) => name),
    }))
    .toSorted((a, b) => b.raidDate.localeCompare(a.raidDate));
};

export interface RepeatedAward {
  award: Award;
  first: Award;
  /** Not stored yet, so nobody has looked at it before. */
  isNew: boolean;
}

export interface Preview {
  changed: { award: Award; changes: Change[] }[];
  /** The ID is stored with a different item. Never overwritten. */
  conflicts: { award: Award; stored: StoredAward }[];
  /** Awards on dates that aren't ticked and weren't left out before. */
  ignore: string[];
  /** Everything on the ticked dates that ends up stored. */
  included: Award[];
  missing: { looksLikeReaward: boolean; stored: StoredAward }[];
  /** New awards, and awards that come back after an undone import. */
  new: Award[];
  newCharacters: string[];
  /** The same player already got the same item earlier on that date. */
  repeated: RepeatedAward[];
  /** Removed by an earlier import or by hand. Stays removed unless restored. */
  removedEarlier: StoredAward[];
  unchanged: number;
  /** Button names that no response has yet. They don't block the import. */
  unknownResponses: { count: number; name: string }[];
}

/**
 * The addon sometimes awards a whole session twice, and saves both. The second
 * time people may not have answered again, so the first one is right.
 */
const findRepeated = (
  awards: Award[],
  added: Award[],
  uncountedNames: string[]
): RepeatedAward[] => {
  const uncounted = new Set(uncountedNames.map(toNameKey));
  return [
    ...Map.groupBy(
      awards.filter(
        ({ response, responseId }) =>
          !uncounted.has(toNameKey(response)) &&
          // Otherwise the winner passed or didn't answer.
          isButtonNumber(responseId)
      ),
      ({ itemId, player, sourceId }) =>
        `${getRaidDate(sourceId)} ${itemId} ${toNameKey(player)}`
    ).values(),
  ].flatMap((group) => {
    const [first, ...rest] = group.toSorted(
      (a, b) =>
        getAwardedAt(a.sourceId).getTime() - getAwardedAt(b.sourceId).getTime()
    );
    return first
      ? rest.map((award) => ({ award, first, isNew: added.includes(award) }))
      : [];
  });
};

const findUnknownResponses = (awards: Award[], responseNames: string[]) => {
  const known = new Set(responseNames.map(toNameKey));
  const unknown = awards.filter(
    ({ isAwardReason, response, responseId }) =>
      (isAwardReason || isButtonNumber(responseId)) &&
      !isPlaceholder(response) &&
      !known.has(toNameKey(response))
  );
  return [
    ...Map.groupBy(unknown, ({ response }) => toNameKey(response)).values(),
  ].map((group) => ({ count: group.length, name: group[0]?.response ?? "" }));
};

const findMissing = (
  { awards, format }: ParsedExport,
  stored: StoredAward[],
  added: Award[]
): Preview["missing"] => {
  const exportedIds = new Set(awards.map(({ sourceId }) => sourceId));
  const exportedRaids = new Set(
    awards.map((award) => serializeRaid(getRaidKey(award)))
  );
  const times = awards.map(({ sourceId }) => getAwardedAt(sourceId).getTime());
  const first = Math.min(...times);
  const last = Math.max(...times);
  // One new award of an item can only replace one old award of it.
  const replacements = Map.groupBy(
    added,
    ({ itemId, sourceId }) => `${getRaidDate(sourceId)} ${itemId}`
  );

  return stored
    .filter((award) => {
      const { removedBy, sourceId } = award;
      const time = getAwardedAt(sourceId).getTime();
      // JSON follows the in-game filters, so it may only cover a part.
      const isCovered =
        format === "player_export" || (time >= first && time <= last);
      return (
        removedBy === null &&
        isCovered &&
        // Someone from another group may not have this group's loot.
        exportedRaids.has(serializeRaid(getRaidKey(award))) &&
        !exportedIds.has(sourceId)
      );
    })
    .map((award) => ({
      looksLikeReaward:
        replacements.get(`${award.raidDate} ${award.itemId}`)?.pop() !==
        undefined,
      stored: award,
    }));
};

/** Compares the ticked dates of an export with the database. */
export const buildPreview = (
  parsed: ParsedExport,
  context: ImportContext,
  options: { dates: ReadonlySet<string>; includeSmall: boolean }
): Preview => {
  const storedById = new Map(
    context.stored.map((stored) => [stored.sourceId, stored])
  );
  const alreadyIgnored = new Set(context.ignored);
  const knownNameKeys = new Set(context.knownNameKeys);
  const preview: Preview = {
    changed: [],
    conflicts: [],
    ignore: [],
    included: [],
    missing: [],
    new: [],
    newCharacters: [],
    removedEarlier: context.stored.filter(
      ({ raidDate, removedBy }) =>
        removedBy === "import" && options.dates.has(raidDate)
    ),
    repeated: [],
    unchanged: 0,
    unknownResponses: [],
  };
  const { included } = preview;

  for (const award of parsed.awards) {
    const stored = storedById.get(award.sourceId);
    if (!isLargeEnough(award, options.includeSmall)) {
      continue;
    }
    if (!options.dates.has(getRaidDate(award.sourceId))) {
      if (!stored && !alreadyIgnored.has(award.sourceId)) {
        preview.ignore.push(award.sourceId);
      }
      continue;
    }
    if (stored && stored.itemId !== award.itemId) {
      preview.conflicts.push({ award, stored });
      continue;
    }
    if (stored?.removedBy === "import") {
      continue;
    }
    included.push(award);
    if (!stored || stored.removedBy === "undo") {
      preview.new.push(award);
      continue;
    }
    const changes = getChanges(stored, award);
    if (changes.length > 0) {
      preview.changed.push({ award, changes });
    } else {
      preview.unchanged += 1;
    }
  }

  const newCharacters = new Map(
    included
      .flatMap(({ contenders, player }) => [
        player,
        ...(contenders ?? []).map(({ name }) => name),
      ])
      .map((name) => [toNameKey(name), name])
  );
  preview.newCharacters = [...newCharacters]
    .filter(([key]) => !knownNameKeys.has(key))
    .map(([, name]) => name)
    .toSorted((a, b) => a.localeCompare(b));
  preview.repeated = findRepeated(
    included,
    preview.new,
    context.uncountedNames
  );
  preview.unknownResponses = findUnknownResponses(
    included,
    context.responseNames
  );
  preview.missing = findMissing(
    parsed,
    context.stored.filter(({ raidDate }) => options.dates.has(raidDate)),
    preview.new
  );
  return preview;
};
