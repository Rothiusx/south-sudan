import { z } from "zod";

/** What makes a raid its own: the night, the instance and the group. */
export const raidKeySchema = z.object({
  instance: z.string().min(1).max(200),
  instanceSize: z.number().int().min(0).max(100),
  /** Who handed out the loot. Empty when the export didn't say. */
  lootedBy: z.string().max(200),
  raidDate: z.iso.date(),
});

export type RaidKey = z.infer<typeof raidKeySchema>;

/** The key as text, to compare and look up raids. */
export const serializeRaid = ({
  instance,
  instanceSize,
  lootedBy,
  raidDate,
}: RaidKey) => JSON.stringify([raidDate, instance, instanceSize, lootedBy]);

/** Raids with the same one are groups that nobody can both be in. */
export const toInstanceNight = ({
  instance,
  instanceSize,
  raidDate,
}: Omit<RaidKey, "lootedBy">) =>
  JSON.stringify([raidDate, instance, instanceSize]);

/** "Mira Kestrel" -> "Mira Kestrel’s group" */
export const formatGroup = (lootedBy: string) =>
  lootedBy === "" ? "unknown group" : `${lootedBy}’s group`;

/** Adds a name. The group is only in it when there were several that night. */
export const nameRaids = <T extends RaidKey>(raids: T[]) => {
  const groups = Map.groupBy(raids, toInstanceNight);
  return raids.map((raid) => ({
    ...raid,
    name:
      groups.get(toInstanceNight(raid))?.length === 1
        ? raid.instance
        : `${raid.instance}, ${formatGroup(raid.lootedBy)}`,
  }));
};
