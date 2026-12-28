import { z } from "zod";

import { formatRaidDate } from "#/lib/raid-date";

import type { LootAward, Raid } from "./loot.server";

const text = z.string().optional().catch(undefined);
const isoDate = z.iso.date().optional().catch(undefined);

/** The filters in the URL. Anything invalid is ignored. */
export const lootSearchSchema = z.object({
  from: isoDate,
  instance: text,
  item: text,
  player: z.number().int().optional().catch(undefined),
  playerClass: text,
  response: text,
  /** Only officers have hidden awards to show. */
  showHidden: z.literal(true).optional().catch(undefined),
  to: isoDate,
  type: text,
});

export type LootSearch = z.infer<typeof lootSearchSchema>;

export const unknownType = "Unknown";

export const getItemType = ({ item }: Pick<LootAward, "item">) =>
  item.type ?? unknownType;

const matches = <T>(filter: T | undefined, value: T) =>
  filter === undefined || filter === value;

export const filterAwards = (awards: LootAward[], search: LootSearch) => {
  const itemText = search.item?.trim().toLowerCase() ?? "";
  return awards.filter(
    (award) =>
      (search.showHidden === true || !award.isHidden) &&
      matches(search.player, award.character.playerId) &&
      matches(search.playerClass, award.character.playerClass ?? "") &&
      matches(search.response, award.response) &&
      matches(search.instance, award.instance) &&
      matches(search.type, getItemType(award)) &&
      award.item.name.toLowerCase().includes(itemText) &&
      award.raidDate >= (search.from ?? "") &&
      award.raidDate <= (search.to ?? "9999")
  );
};

/** A raid's loot as a Discord message, one line per player. */
export const toDiscordText = (
  { name: raidName, raidDate }: Pick<Raid, "name" | "raidDate">,
  awards: LootAward[]
) => {
  // Discord is read by everyone, so never copy what only officers may see.
  const byName = Map.groupBy(
    awards.filter(({ isHidden }) => !isHidden),
    ({ character }) => character.name
  );
  const lines = [...byName]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, received]) => {
      const list = received.map(
        ({ item, response }) => `${item.name} (${response})`
      );
      return `${name}: ${list.join(", ")}`;
    });
  return [
    `**Loot of ${raidName}, ${formatRaidDate(raidDate)}**`,
    ...lines,
  ].join("\n");
};
