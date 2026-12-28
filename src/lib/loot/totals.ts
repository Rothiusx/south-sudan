import type { Loot } from "./loot.server";

const countBy = <T>(values: T[], getKey: (value: T) => string) =>
  new Map(
    [...Map.groupBy(values, getKey)].map(([key, group]) => [key, group.length])
  );

/** Awards per character and response. Only what counts as loot. */
export const getCharacterTotals = ({ awards }: Pick<Loot, "awards">) =>
  [
    ...Map.groupBy(
      awards.filter(({ countsAsLoot }) => countsAsLoot),
      ({ characterId }) => characterId
    ),
  ]
    .map(([characterId, group]) => ({
      character: group[0]?.character ?? "",
      characterId,
      counts: countBy(group, ({ response }) => response),
      total: group.length,
    }))
    .toSorted(
      (a, b) => b.total - a.total || a.character.localeCompare(b.character)
    );

/** What isn't part of the totals, by response. */
export const getUncounted = ({ awards }: Pick<Loot, "awards">) =>
  countBy(
    awards.filter(({ countsAsLoot }) => !countsAsLoot),
    ({ response }) => response
  );
