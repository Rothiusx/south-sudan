import type { Character, Loot } from "./loot.server";

export const countBy = <T>(values: T[], getKey: (value: T) => string) =>
  new Map(
    [...Map.groupBy(values, getKey)].map(([key, group]) => [key, group.length])
  );

export interface TotalsRow {
  /** Dates with a checklist. Undefined when no date has one. */
  attended: number | undefined;
  /** BiS and Upgrade per attended raid, only on dates with a checklist. */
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

type LootSummary = Pick<Loot, "awards" | "characters" | "raids">;

const summarize = ({ awards, raids }: LootSummary, owned: Character[]) => {
  const ids = new Set(owned.map(({ id }) => id));
  const counted = awards.filter(
    ({ character, countsAsLoot }) => countsAsLoot && ids.has(character.id)
  );
  const bigUpgradeDates = counted
    .filter(({ value }) => value?.isBigUpgrade === true)
    .map(({ raidDate }) => raidDate);
  const recorded = raids.filter(({ attended }) => attended.length > 0);
  const recordedDates = new Set(recorded.map(({ raidDate }) => raidDate));
  // A main and an alt on the same date count once.
  const attended = recorded.filter((raid) =>
    raid.attended.some(({ characterId }) => ids.has(characterId))
  ).length;
  return {
    attended: recorded.length === 0 ? undefined : attended,
    bigUpgradesPerRaid:
      attended === 0
        ? undefined
        : bigUpgradeDates.filter((date) => recordedDates.has(date)).length /
          attended,
    counts: countBy(counted, ({ response }) => response),
    lastBigUpgrade: bigUpgradeDates.toSorted().at(-1),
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
