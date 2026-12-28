import { z } from "zod";

import { toNameKey } from "#/lib/name-key";

export const attendanceSchema = z.object({
  entries: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        /** Both count as attended. */
        status: z.enum(["present", "bench"]),
      })
    )
    .max(500),
  raidDate: z.iso.date(),
});

export type Attendance = z.infer<typeof attendanceSchema>;
export type AttendanceEntry = Attendance["entries"][number];

export interface Person {
  name: string;
  playerClass: string | null;
}

/** What Warcraft Logs knows about a date. */
export type LoggedRaid =
  | { status: "none" | "off" | "unavailable" }
  /** `strangers` were only in a larger raid and are new to the app. */
  | { present: Person[]; status: "found"; strangers: Person[] };

export interface DatePeople {
  people: Person[];
  raidDate: string;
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

const getPeople = (dates: DatePeople[]) =>
  dates.flatMap(({ people }) => people);

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

/**
 * Who to show for a date. `appeared` won or wanted something or is in the logs,
 * so they were there. The export doesn't include people who passed on
 * everything, so `others` lists who was there recently.
 */
export const buildChecklist = (
  raidDate: string,
  dates: DatePeople[],
  logged: LoggedRaid
) => {
  const { present, strangers } =
    logged.status === "found" ? logged : { present: [], strangers: [] };
  const byDate = Map.groupBy(dates, (date) => date.raidDate);
  const appeared = uniquePeople([
    ...present,
    ...getPeople(byDate.get(raidDate) ?? []),
  ]);
  byDate.delete(raidDate);
  const recent = [...byDate]
    .toSorted(([a], [b]) => b.localeCompare(a))
    .slice(0, recentDates)
    .flatMap(([, group]) => group);
  const appearedKeys = new Set(appeared.map(({ name }) => toNameKey(name)));
  return {
    appeared: appeared.toSorted(byName),
    logged,
    others: uniquePeople([...strangers, ...getPeople(recent)])
      .filter(({ name }) => !appearedKeys.has(toNameKey(name)))
      .toSorted(byName),
  };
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
