import { z } from "zod";

import { toNameKey } from "#/lib/name-key";
import type { RaidKey } from "#/lib/raid";
import { toRaidDate } from "#/lib/raid-date";

import type { Person } from "./checklist";
import { uniquePeople } from "./checklist";

export const reportSchema = z.object({
  fights: z
    .array(
      z.object({
        friendlyPlayers: z.array(z.number()).nullable(),
        /** Players the raid is made for. Null for some old logs. */
        size: z.number().nullable(),
        /** Milliseconds since the start of the report. */
        startTime: z.number(),
      })
    )
    .nullable(),
  masterData: z
    .object({
      actors: z.array(
        z.object({ id: z.number(), name: z.string(), subType: z.string() })
      ),
    })
    .nullable(),
  startTime: z.number(),
});

export type Report = z.infer<typeof reportSchema>;

/**
 * Who fought a boss in this raid. A report also names everyone who only walked
 * by, and can go on with something else, so only fights of the right size count.
 * Two groups can raid at once, so whoever handed out the loot has to be in them.
 */
export const getRaidPeople = (
  { instanceSize, lootedBy, raidDate }: RaidKey,
  reports: Report[]
) => {
  const looterKey = toNameKey(lootedBy);
  const fights = reports.flatMap((report) => {
    const actors = new Map(
      report.masterData?.actors.map((actor) => [actor.id, actor])
    );
    return (report.fights ?? [])
      .filter(
        ({ size, startTime }) =>
          size === instanceSize &&
          toRaidDate(new Date(report.startTime + startTime)) === raidDate
      )
      .map(({ friendlyPlayers }) =>
        (friendlyPlayers ?? []).flatMap((id): Person[] => {
          const actor = actors.get(id);
          return actor
            ? [
                {
                  name: actor.name,
                  playerClass:
                    actor.subType === "Unknown"
                      ? null
                      : actor.subType.toUpperCase(),
                },
              ]
            : [];
        })
      );
  });
  return uniquePeople(
    fights
      .filter(
        (people) =>
          looterKey === "" ||
          people.some(({ name }) => toNameKey(name) === looterKey)
      )
      .flat()
  );
};
