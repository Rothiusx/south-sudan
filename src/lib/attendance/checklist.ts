import { z } from "zod";

import { toNameKey } from "#/lib/name-key";
import type { RaidKey } from "#/lib/raid";
import { raidKeySchema, serializeRaid } from "#/lib/raid";

const entriesSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(200),
      /** Someone without loot only has one in Warcraft Logs. */
      playerClass: z.string().max(200).nullish(),
      /** Both count as attended. */
      status: z.enum(["present", "bench"]),
    })
  )
  .max(500);

export const attendanceSchema = z.object({
  entries: entriesSchema,
  raidId: z.number().int(),
});

/** While importing, a raid may not be stored yet and have no ID. */
export const importedAttendanceSchema = z.object({
  entries: entriesSchema,
  raid: raidKeySchema,
});

export type Attendance = z.infer<typeof attendanceSchema>;
export type ImportedAttendance = z.infer<typeof importedAttendanceSchema>;
export type AttendanceEntry = Attendance["entries"][number];

export interface Person {
  name: string;
  playerClass: string | null;
}

/** What Warcraft Logs knows about a raid. */
export type LoggedRaid =
  | { status: "none" | "off" | "unavailable" }
  /** `strangers` are new to the app and were in a raid for more people. */
  | { present: Person[]; status: "found"; strangers: Person[] };

export interface RaidPeople {
  people: Person[];
  raid: RaidKey;
}

/** Officers pick from everyone who was there on this many other dates. */
export const recentDates = 4;

/** Someone can be listed several times, and not always with a class. */
export const uniquePeople = (people: Person[]) => {
  const byKey = new Map<string, Person>();
  for (const { name, playerClass } of people) {
    const key = toNameKey(name);
    byKey.set(key, {
      name,
      playerClass: playerClass ?? byKey.get(key)?.playerClass ?? null,
    });
  }
  return [...byKey.values()];
};

const getPeople = (raids: RaidPeople[]) =>
  raids.flatMap(({ people }) => people);

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

/**
 * Who to show for a raid. `appeared` won or wanted something or is in the logs,
 * so they were there. The export doesn't include people who passed on
 * everything, so `others` lists who was there recently, or in another raid that
 * night.
 */
export const buildChecklist = (
  raid: RaidKey,
  raids: RaidPeople[],
  logged: LoggedRaid
) => {
  const { present, strangers } =
    logged.status === "found" ? logged : { present: [], strangers: [] };
  const key = serializeRaid(raid);
  const { others = [], own = [] } = Object.groupBy(raids, (other) =>
    serializeRaid(other.raid) === key ? "own" : "others"
  );
  const appeared = uniquePeople([...present, ...getPeople(own)]);
  const earlierDates = [...new Set(others.map((other) => other.raid.raidDate))]
    .filter((raidDate) => raidDate !== raid.raidDate)
    .toSorted((a, b) => b.localeCompare(a));
  const dates = new Set([raid.raidDate, ...earlierDates.slice(0, recentDates)]);
  const recent = others.filter((other) => dates.has(other.raid.raidDate));
  const appearedKeys = new Set(appeared.map(({ name }) => toNameKey(name)));
  return {
    appeared: appeared.toSorted(byName),
    logged,
    others: uniquePeople([...strangers, ...getPeople(recent)])
      .filter(({ name }) => !appearedKeys.has(toNameKey(name)))
      .toSorted(byName),
  };
};

/** Adds what the checklist knows, for people the app has no class of yet. */
export const addClasses = (
  entries: AttendanceEntry[],
  {
    appeared,
    others,
  }: Pick<ReturnType<typeof buildChecklist>, "appeared" | "others">
): AttendanceEntry[] => {
  const classes = new Map(
    [...appeared, ...others].map(({ name, playerClass }) => [
      toNameKey(name),
      playerClass,
    ])
  );
  return entries.map((entry) => ({
    ...entry,
    playerClass: classes.get(toNameKey(entry.name)),
  }));
};

export const setStatus = (
  entries: AttendanceEntry[],
  name: string,
  status: AttendanceEntry["status"] | null
): AttendanceEntry[] => {
  const key = toNameKey(name);
  const rest = entries.filter((entry) => toNameKey(entry.name) !== key);
  return status === null ? rest : [...rest, { name, status }];
};

/** Names pasted one per line. Keeps the status of who is already ticked. */
export const addNames = (entries: AttendanceEntry[], text: string) => {
  const ticked = new Set(entries.map(({ name }) => toNameKey(name)));
  const added = new Map(
    text
      .split("\n")
      .map((line) => line.trim().replaceAll(/\s+/gu, " "))
      .filter((name) => name !== "" && !ticked.has(toNameKey(name)))
      .map((name) => [toNameKey(name), name])
  );
  return [
    ...entries,
    ...[...added.values()].map((name) => ({
      name,
      status: "present" as const,
    })),
  ];
};
