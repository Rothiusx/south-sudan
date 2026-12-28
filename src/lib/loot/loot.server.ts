import { desc, eq, isNull } from "drizzle-orm";

import { db } from "#/db/index.server";
import { awardOverrides, awards, characters, items, raids } from "#/db/schema";
import type { Role } from "#/lib/access";
import { hasRole } from "#/lib/access";
import {
  createResolver,
  getResponseName,
  isVisibleToMembers,
} from "#/lib/responses/resolve";
import { readResponses } from "#/lib/responses/responses.server";

/**
 * All awards this role may see, newest first. What is hidden from members is
 * left out here, so it never reaches their browser. Has no notes or votes.
 */
export const readLoot = async (role: Role) => {
  const isOfficer = hasRole(role, "officer");
  const { labels, values } = await readResponses();
  const { resolveWinner } = createResolver(values, labels);
  const rows = await db
    .select({
      character: characters.name,
      characterId: characters.id,
      correctedTo: awardOverrides.categoryId,
      id: awards.id,
      isAwardReason: awards.isAwardReason,
      isExcluded: awardOverrides.excluded,
      item: items.name,
      itemId: items.itemId,
      lootedBy: awards.lootedBy,
      raidDate: raids.raidDate,
      response: awards.rawResponse,
      responseId: awards.responseId,
      typeCode: awards.typeCode,
    })
    .from(awards)
    .innerJoin(raids, eq(raids.id, awards.raidId))
    .innerJoin(characters, eq(characters.id, awards.characterId))
    .innerJoin(items, eq(items.itemId, awards.itemId))
    .leftJoin(awardOverrides, eq(awardOverrides.awardId, awards.id))
    .where(isNull(awards.deletedAt))
    .orderBy(desc(awards.awardedAt), desc(awards.id));

  return {
    awards: rows.flatMap((row) => {
      const resolved = resolveWinner(row, row.correctedTo);
      if (!isOfficer && !isVisibleToMembers(resolved)) {
        return [];
      }
      const value = resolved.status === "value" ? resolved.value : null;
      return [
        {
          character: row.character,
          characterId: row.characterId,
          countsAsLoot:
            (value?.countsAsLoot ?? false) && row.isExcluded !== true,
          id: row.id,
          item: row.item,
          itemId: row.itemId,
          raidDate: row.raidDate,
          response: getResponseName(resolved),
          status: resolved.status,
        },
      ];
    }),
    values: values
      .filter(({ visibleTo }) => isOfficer || visibleTo === "members")
      .map(({ color, countsAsLoot, name }) => ({ color, countsAsLoot, name })),
  };
};

export type Loot = Awaited<ReturnType<typeof readLoot>>;
