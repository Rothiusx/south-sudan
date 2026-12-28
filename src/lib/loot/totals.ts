import type { Character, Loot, LootAward } from "./loot.server";

export const countBy = <T>(values: T[], getKey: (value: T) => string) =>
  new Map(
    [...Map.groupBy(values, getKey)].map(([key, group]) => [key, group.length])
  );

export interface TotalsRow {
  /** Raids with a checklist. Undefined when no raid has one. */
  attended: number | undefined;
  /** BiS and Upgrade per attended raid, only from raids with a checklist. */
  bigUpgradesPerRaid: number | undefined;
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

/** BiS and Upgrade that count as loot. */
export const getBigUpgrades = (awards: LootAward[]) =>
  awards.filter(
    ({ countsAsLoot, value }) => countsAsLoot && value?.isBigUpgrade === true
  );

type LootSummary = Pick<Loot, "awards" | "characters" | "raids">;

const summarize = ({ awards, raids }: LootSummary, owned: Character[]) => {
  const ids = new Set(owned.map(({ id }) => id));
  const counted = awards.filter(
    ({ character, countsAsLoot }) => countsAsLoot && ids.has(character.id)
  );
  const bigUpgrades = getBigUpgrades(counted);
  const recorded = raids.filter(({ attended }) => attended.length > 0);
  const recordedIds = new Set(recorded.map(({ id }) => id));
  const countedRaids = recorded.filter(({ isCounted }) => isCounted);
  // A main and an alt in the same raid count once.
  const attended = countedRaids.filter((raid) =>
    raid.attended.some(({ characterId }) => ids.has(characterId))
  ).length;
  return {
    attended: countedRaids.length === 0 ? undefined : attended,
    bigUpgradesPerRaid:
      attended === 0
        ? undefined
        : bigUpgrades.filter(({ raidId }) => recordedIds.has(raidId)).length /
          attended,
    counts: countBy(counted, ({ response }) => response),
    lastBigUpgrade: bigUpgrades
      .map(({ raidDate }) => raidDate)
      .toSorted()
      .at(-1),
    total: counted.length,
  };
};

/** One row per player, with what counts as loot. */
export const getPlayerTotals = (loot: LootSummary): TotalsRow[] =>
  [...Map.groupBy(loot.characters, ({ playerId }) => playerId)].map(
    ([playerId, owned]) => {
      const sorted = owned.toSorted(
        (a, b) => Number(b.isMain) - Number(a.isMain)
      );
      const [main] = sorted;
      return {
        ...summarize(loot, owned),
        characters:
          owned.length === 1
            ? []
            : sorted.map((character) => ({
                ...summarize(loot, [character]),
                characters: [],
                id: `character-${character.id}`,
                name: character.name,
                playerClass: character.playerClass,
                playerId,
              })),
        id: `player-${playerId}`,
        name: main?.player ?? "",
        playerClass: main?.playerClass ?? null,
        playerId,
      };
    }
  );
/** What isn't part of the totals, by response. */
export const getUncounted = ({ awards }: Pick<Loot, "awards">) =>
  countBy(
    awards.filter(({ countsAsLoot }) => !countsAsLoot),
    ({ isExcluded, response }) =>
      isExcluded ? `${response} (left out by an officer)` : response
  );
