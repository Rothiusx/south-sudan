import type { Character, Loot, LootAward } from "./loot.server";

export const countBy = <T>(values: T[], getKey: (value: T) => string) =>
  new Map(
    [...Map.groupBy(values, getKey)].map(([key, group]) => [key, group.length])
  );

export interface TotalsRow {
  /** One row per character, when the player has more than one. */
  characters: TotalsRow[];
  counts: Map<string, number>;
  id: string;
  /** Date of the last BiS or Upgrade. */
  lastBigUpgrade: string | undefined;
  name: string;
  playerClass: string | null;
  playerId: number;
  total: number;
}

const countAwards = (awards: LootAward[]) => {
  const counted = awards.filter(({ countsAsLoot }) => countsAsLoot);
  return {
    counts: countBy(counted, ({ response }) => response),
    lastBigUpgrade: counted
      .filter(({ value }) => value?.isBigUpgrade === true)
      .map(({ raidDate }) => raidDate)
      .toSorted()
      .at(-1),
    total: counted.length,
  };
};

/** One row per player, with what counts as loot. */
export const getPlayerTotals = ({
  awards,
  characters,
}: Pick<Loot, "awards" | "characters">): TotalsRow[] => {
  const byCharacter = Map.groupBy(awards, ({ character }) => character.id);
  const getAwards = (owned: Character[]) =>
    owned.flatMap(({ id }) => byCharacter.get(id) ?? []);

  return [...Map.groupBy(characters, ({ playerId }) => playerId)].map(
    ([playerId, owned]) => ({
      ...countAwards(getAwards(owned)),
      characters:
        owned.length === 1
          ? []
          : owned.map((character) => ({
              ...countAwards(getAwards([character])),
              characters: [],
              id: `character-${character.id}`,
              name: character.name,
              playerClass: character.playerClass,
              playerId,
            })),
      id: `player-${playerId}`,
      name: owned[0]?.player ?? "",
      playerClass: owned.length === 1 ? (owned[0]?.playerClass ?? null) : null,
      playerId,
    })
  );
};

/** What isn't part of the totals, by response. */
export const getUncounted = ({ awards }: Pick<Loot, "awards">) =>
  countBy(
    awards.filter(({ countsAsLoot }) => !countsAsLoot),
    ({ isExcluded, response }) =>
      isExcluded ? `${response} (left out by an officer)` : response
  );
