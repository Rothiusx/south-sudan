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

export interface DatePeople {
  people: { name: string; playerClass: string | null }[];
  raidDate: string;
}

/** Officers pick from everyone who was there on this many other dates. */
export const recentDates = 4;

const uniquePeople = (dates: DatePeople[]) => [
  ...new Map(
    dates
      .flatMap(({ people }) => people)
      .map((person) => [toNameKey(person.name), person])
  ).values(),
];

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

/**
 * Who to show for a date. `appeared` won or wanted something, so they were
 * there. The export doesn't include people who passed on everything, so
 * `others` lists who was there recently.
 */
export const buildChecklist = (raidDate: string, dates: DatePeople[]) => {
  const byDate = Map.groupBy(dates, (date) => date.raidDate);
  const appeared = uniquePeople(byDate.get(raidDate) ?? []);
  byDate.delete(raidDate);
  const recent = [...byDate]
    .toSorted(([a], [b]) => b.localeCompare(a))
    .slice(0, recentDates)
    .flatMap(([, group]) => group);
  const appearedKeys = new Set(appeared.map(({ name }) => toNameKey(name)));
  return {
    appeared: appeared.toSorted(byName),
    others: uniquePeople(recent)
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
