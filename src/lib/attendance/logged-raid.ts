import { z } from "zod";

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

const mainRaidSize = 20;

/**
 * Who fought a raid boss on a date. A report also names everyone who only
 * walked by, and can go on with a dungeon after the raid, so only boss fights
 * in raids count. Several people can log the same night.
 */
export const getRaidPeople = (raidDate: string, reports: Report[]) => {
  const fights = reports.flatMap((report) => {
    const actors = new Map(
      report.masterData?.actors.map((actor) => [actor.id, actor])
    );
    return (report.fights ?? [])
      .filter(
        ({ startTime }) =>
          toRaidDate(new Date(report.startTime + startTime)) === raidDate
      )
      .map(({ friendlyPlayers, size }) => ({
        people: (friendlyPlayers ?? []).flatMap((id): Person[] => {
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
        }),
        size: size ?? 0,
      }));
  });
  const getPeople = (isIncluded: (size: number) => boolean) =>
    uniquePeople(
      fights
        .filter(({ size }) => isIncluded(size))
        .flatMap(({ people }) => people)
    );
  return {
    /** From raids for more people, where strangers often fill the group. */
    larger: getPeople((size) => size > mainRaidSize),
    main: getPeople((size) => size === mainRaidSize),
  };
};
