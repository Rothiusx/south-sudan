import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { uncountedInstances } from "#/config/raids";
import { db } from "#/db/index.server";
import {
  attendance,
  awardContenders,
  awardOverrides,
  awards,
  characters,
  instances,
  items,
  players,
  raids,
} from "#/db/schema";
import type { Role } from "#/lib/access";
import { hasRole } from "#/lib/access";
import {
  hasLoot,
  newestRaids,
  raidKeyColumns,
} from "#/lib/attendance/attendance.server";
import { parseItemReference } from "#/lib/item-reference";
import { toNameKey } from "#/lib/name-key";
import { nameRaids, toInstanceNight } from "#/lib/raid";
import type { ResolvedResponse, ResponseValue } from "#/lib/responses/resolve";
import {
  createResolver,
  getResponseName,
  isVisibleToMembers,
} from "#/lib/responses/resolve";
import { readResponses } from "#/lib/responses/responses.server";
import { readSettings } from "#/lib/settings.server";

export interface Character {
  id: number;
  /** The player is named after this one. */
  isMain: boolean;
  name: string;
  player: string;
  playerClass: string | null;
  playerId: number;
}

const bigUpgradeNames = new Set(["bis", "upgrade"]);
const highlightNames = new Set([...bigUpgradeNames, "mob type bis"]);

/**
 * `isBigUpgrade` marks BiS and Upgrade, `isHighlight` also Mob Type BiS.
 * They're found by their button names, so this still works after an officer
 * renames or merges them.
 */
const toLootValue = (
  { color, countsAsLoot, name, names }: ResponseValue,
  order: number
) => ({
  color,
  countsAsLoot,
  isBigUpgrade: names.some((owned) => bigUpgradeNames.has(toNameKey(owned))),
  isHighlight: names.some((owned) => highlightNames.has(toNameKey(owned))),
  name,
  order,
});

export type LootValue = ReturnType<typeof toLootValue>;

const readCharacters = async () => {
  const rows = await db
    .select({
      id: characters.id,
      mainCharacterId: players.mainCharacterId,
      name: characters.name,
      player: players.displayName,
      playerClass: characters.class,
      playerId: characters.playerId,
    })
    .from(characters)
    .innerJoin(players, eq(players.id, characters.playerId));
  return new Map(
    rows.map(({ mainCharacterId, ...row }): [number, Character] => [
      row.id,
      {
        ...row,
        isMain: mainCharacterId === null || mainCharacterId === row.id,
      },
    ])
  );
};

/** Raids with loot, newest first. Nobody attended means not recorded. */
const readRaids = async () => {
  const rows = await db
    .select({
      characterId: attendance.characterId,
      raid: { ...raidKeyColumns, id: raids.id },
      status: attendance.status,
    })
    .from(raids)
    .innerJoin(instances, eq(instances.id, raids.instanceId))
    .leftJoin(attendance, eq(attendance.raidId, raids.id))
    .where(hasLoot())
    .orderBy(...newestRaids);
  const byRaid = Map.groupBy(rows, ({ raid }) => raid.id);
  const raidRows = [...byRaid.values()].flatMap((group) =>
    group.slice(0, 1).map(({ raid }) => raid)
  );
  return nameRaids(raidRows).map((raid) => ({
    ...raid,
    attended: (byRaid.get(raid.id) ?? []).flatMap(({ characterId, status }) =>
      characterId === null || status === null ? [] : [{ characterId, status }]
    ),
    /** Whether it's one of the raids that someone attended. */
    isCounted: !uncountedInstances.has(raid.instance),
  }));
};

export type Raid = Awaited<ReturnType<typeof readRaids>>[number];

/** Tier tokens are "Armor Token" in the export. */
const toItemType = (type: string | null) =>
  type?.endsWith("Token") === true ? "Token" : type;

const readAwardRows = async (awardId?: number) =>
  await db
    .select({
      characterId: awards.characterId,
      correctedTo: awardOverrides.categoryId,
      id: awards.id,
      instance: instances.name,
      isAwardReason: awards.isAwardReason,
      isExcluded: awardOverrides.excluded,
      item: { id: items.itemId, name: items.name, type: items.subType },
      lootedBy: awards.lootedBy,
      raidDate: raids.raidDate,
      raidId: awards.raidId,
      replaced1: awards.replaced1,
      replaced2: awards.replaced2,
      response: awards.rawResponse,
      responseId: awards.responseId,
      slot: items.equipLoc,
      typeCode: awards.typeCode,
    })
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(instances, eq(instances.id, awards.instanceId))
    .innerJoin(items, eq(items.itemId, awards.itemId))
    .leftJoin(awardOverrides, eq(awardOverrides.awardId, awards.id))
    .where(
      and(
        isNull(awards.deletedAt),
        awardId === undefined ? undefined : eq(awards.id, awardId)
      )
    )
    .orderBy(desc(awards.awardedAt), desc(awards.id));

const readContenderRows = async (awardId?: number) =>
  await db
    .select({
      awardId: awardContenders.awardId,
      characterId: awardContenders.characterId,
      ilvl: awardContenders.ilvl,
      responseId: awardContenders.rawResponseId,
      roll: awardContenders.roll,
    })
    .from(awardContenders)
    .innerJoin(awards, eq(awards.id, awardContenders.awardId))
    .where(
      and(
        isNull(awards.deletedAt),
        awardId === undefined ? undefined : eq(awards.id, awardId)
      )
    );

/**
 * Every page reads loot through this. It leaves out what the role may not see,
 * so that never reaches the browser. It has no notes or votes for anyone:
 * officers get those from `readAwardDetails`.
 */
const readVisible = async (role: Role, awardId?: number) => {
  const isOfficer = hasRole(role, "officer");
  const { labels, values } = await readResponses();
  const { resolveContender, resolveWinner } = createResolver(values, labels);
  const [settings, characterById, awardRows, contenderRows] = await Promise.all(
    [
      readSettings(),
      readCharacters(),
      readAwardRows(awardId),
      readContenderRows(awardId),
    ]
  );
  const showsContenders =
    isOfficer || settings.contendersVisibleTo === "members";
  const lootValues = new Map(
    values.map((value, order) => [value, toLootValue(value, order)])
  );
  const describe = (resolved: ResolvedResponse) => ({
    response: getResponseName(resolved),
    status: resolved.status,
    value:
      resolved.status === "value"
        ? (lootValues.get(resolved.value) ?? null)
        : null,
  });
  const contendersByAward = Map.groupBy(
    contenderRows,
    (contender) => contender.awardId
  );

  const visible = awardRows.flatMap((row) => {
    const character = characterById.get(row.characterId);
    const resolved = resolveWinner(row, row.correctedTo);
    const isHidden = !isVisibleToMembers(resolved);
    if (!character || (isHidden && !isOfficer)) {
      return [];
    }
    const contenders = (contendersByAward.get(row.id) ?? []).flatMap(
      ({ characterId, ilvl, responseId, roll }) => {
        const contender = characterById.get(characterId);
        const wanted = resolveContender({ ...row, responseId });
        return contender &&
          showsContenders &&
          wanted.status !== "no-request" &&
          (isOfficer || isVisibleToMembers(wanted))
          ? [{ character: contender, ilvl, roll, ...describe(wanted) }]
          : [];
      }
    );
    const described = describe(resolved);
    const isExcluded = row.isExcluded ?? false;
    const award = {
      ...described,
      character,
      contenderCount: contenders.length,
      countsAsLoot: (described.value?.countsAsLoot ?? false) && !isExcluded,
      id: row.id,
      instance: row.instance,
      isExcluded,
      /** Officers only. Such awards never get here for a member. */
      isHidden,
      item: { ...row.item, type: toItemType(row.item.type) },
      raidDate: row.raidDate,
      raidId: row.raidId,
      replaced: [row.replaced1, row.replaced2].flatMap(parseItemReference),
      slot: row.slot,
    };
    return [{ award, contenders }];
  });

  return {
    characterById,
    values: [...lootValues]
      .filter(([{ visibleTo }]) => isOfficer || visibleTo === "members")
      .map(([, lootValue]) => lootValue),
    visible,
  };
};

type Visible = Awaited<ReturnType<typeof readVisible>>["visible"];

/** Includes people who never got anything, but asked or were there. */
const getPeople = (
  visible: Visible,
  raidRows: Raid[],
  characterById: Map<number, Character>
) => {
  const ids = new Set([
    ...visible.flatMap(({ award, contenders }) =>
      [award, ...contenders].map(({ character }) => character.id)
    ),
    ...raidRows.flatMap(({ attended }) =>
      attended.map(({ characterId }) => characterId)
    ),
  ]);
  return [...characterById.values()].filter(({ id }) => ids.has(id));
};

export const readLoot = async (role: Role) => {
  const [{ characterById, values, visible }, raidRows] = await Promise.all([
    readVisible(role),
    readRaids(),
  ]);
  return {
    awards: visible.map(({ award }) => award),
    characters: getPeople(visible, raidRows, characterById),
    raids: raidRows,
    values,
  };
};
export type Loot = Awaited<ReturnType<typeof readLoot>>;
export type LootAward = Loot["awards"][number];

/** Who asked for an item and never got it, by character. Latest first. */
const getMissedOut = (visible: Visible) => {
  const received = new Set(
    visible
      .filter(({ award }) => !award.isHidden)
      .map(({ award }) => `${award.character.id} ${award.item.id}`)
  );
  const requests = visible.flatMap(({ award, contenders }) =>
    contenders
      // Someone who offered to disenchant it didn't want it.
      .filter(({ value }) => value?.countsAsLoot ?? true)
      .map(({ character, response, value }) => ({
        character,
        item: award.item,
        raidDate: award.raidDate,
        response,
        value,
      }))
  );
  return [
    ...Map.groupBy(
      requests,
      ({ character, item }) => `${character.id} ${item.id}`
    ),
  ].flatMap(([key, group]) => {
    const [latest] = group;
    return latest && !received.has(key)
      ? [{ ...latest, times: group.length }]
      : [];
  });
};

export type MissedItem = ReturnType<typeof getMissedOut>[number];

interface PlayerRaid extends Pick<Raid, "id" | "name" | "raidDate"> {
  status: "absent" | "bench" | "not-recorded" | "present";
}

/**
 * The raids someone could have been in. Nobody can be in two groups of the same
 * instance at once, so being in one doesn't mean missing the other.
 */
const getPlayerRaids = (raidRows: Raid[], own: Character[]) => {
  const ownIds = new Set(own.map(({ id }) => id));
  const nights = Map.groupBy(
    raidRows.filter(({ isCounted }) => isCounted),
    toInstanceNight
  );
  return [...nights.values()].flatMap((groups): PlayerRaid[] => {
    const attended = groups.flatMap((raid): PlayerRaid[] => {
      const statuses = raid.attended
        .filter(({ characterId }) => ownIds.has(characterId))
        .map(({ status }) => status);
      const { id, name, raidDate } = raid;
      // Someone who brought two characters was there once.
      const status = statuses.includes("present") ? "present" : "bench";
      return statuses.length === 0 ? [] : [{ id, name, raidDate, status }];
    });
    if (attended.length > 0) {
      return attended;
    }
    const isRecorded = groups.every((raid) => raid.attended.length > 0);
    return groups.slice(0, 1).map(({ id, instance, raidDate }) => ({
      id,
      name: instance,
      raidDate,
      status: isRecorded ? "absent" : "not-recorded",
    }));
  });
};

export const readPlayer = async (role: Role, playerId: number) => {
  const [{ characterById, visible }, raidRows] = await Promise.all([
    readVisible(role),
    readRaids(),
  ]);
  const own = getPeople(visible, raidRows, characterById).filter(
    (character) => character.playerId === playerId
  );
  const [first] = own;
  if (!first) {
    return null;
  }
  const missed = getMissedOut(visible);
  return {
    characters: own
      .toSorted(
        (a, b) =>
          Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name)
      )
      .map((character) => ({
        ...character,
        awards: visible
          .map(({ award }) => award)
          .filter((award) => award.character.id === character.id),
        missed: missed.filter((entry) => entry.character.id === character.id),
      })),
    name: first.player,
    raids: getPlayerRaids(raidRows, own),
  };
};

export const readItem = async (role: Role, itemId: number) => {
  const { visible } = await readVisible(role);
  const ofItem = visible.filter(({ award }) => award.item.id === itemId);
  const [first] = ofItem;
  return first
    ? {
        awards: ofItem.map(({ award }) => award),
        item: { ...first.award.item, slot: first.award.slot },
        missed: getMissedOut(ofItem),
      }
    : null;
};

/** Notes, votes and corrections. Only call this for officers. */
const readOfficerDetails = async (awardId: number) => {
  const { values } = await readResponses();
  const contenders = await db
    .select({
      characterId: awardContenders.characterId,
      note: awardContenders.note,
      votes: awardContenders.votes,
    })
    .from(awardContenders)
    .where(eq(awardContenders.awardId, awardId));
  const [award] = await db
    .select({
      categoryId: awardOverrides.categoryId,
      excluded: awardOverrides.excluded,
      note: awards.note,
      rawResponse: awards.rawResponse,
      reason: awardOverrides.reason,
      votes: awards.votes,
    })
    .from(awards)
    .leftJoin(awardOverrides, eq(awardOverrides.awardId, awards.id))
    .where(eq(awards.id, awardId));
  return award
    ? {
        contenders,
        correction: {
          excluded: award.excluded ?? false,
          reason: award.reason ?? "",
          valueId: award.categoryId,
        },
        note: award.note,
        rawResponse: award.rawResponse,
        values: values.map(({ id, name }) => ({ id, name })),
        votes: award.votes,
      }
    : null;
};

/** What opens under an award. Null when the role may not see the award. */
export const readAwardDetails = async (role: Role, awardId: number) => {
  const { visible } = await readVisible(role, awardId);
  const [found] = visible;
  if (!found) {
    return null;
  }
  const [row] = await db
    .select({ recordedBoss: awards.recordedBoss })
    .from(awards)
    .where(eq(awards.id, awardId));
  return {
    contenders: found.contenders.toSorted(
      (a, b) =>
        (a.value?.order ?? Number.MAX_SAFE_INTEGER) -
          (b.value?.order ?? Number.MAX_SAFE_INTEGER) ||
        (b.roll ?? -1) - (a.roll ?? -1)
    ),
    officer: hasRole(role, "officer")
      ? await readOfficerDetails(awardId)
      : null,
    recordedBoss: row?.recordedBoss ?? null,
  };
};

export type AwardDetails = NonNullable<
  Awaited<ReturnType<typeof readAwardDetails>>
>;

/** "Emberforged Greatblade to Mira Kestrel", for the audit log. */
export const readAwardTitles = async (awardIds: number[]) => {
  const rows = await db
    .select({ character: characters.name, id: awards.id, item: items.name })
    .from(awards)
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .innerJoin(items, eq(items.itemId, awards.itemId))
    .where(inArray(awards.id, awardIds));
  return new Map(
    rows.map(({ character, id, item }) => [id, `${item} to ${character}`])
  );
};
