import type {
  DatePeople,
  LoggedRaid,
  Person,
} from "#/lib/attendance/checklist";
import { buildChecklist } from "#/lib/attendance/checklist";
import { toNameKey } from "#/lib/name-key";

import type { Award } from "./award";
import { getRaidDate } from "./award";
import type { StoredAward } from "./changes";

const toDatePeople = (
  raidDate: string,
  {
    contenders,
    player,
    playerClass,
  }: Pick<Award, "player" | "playerClass"> & {
    contenders?: Award["contenders"] | null;
  }
): DatePeople => ({
  people: [{ name: player, playerClass }, ...(contenders ?? [])].map(
    (person) => ({ name: person.name, playerClass: person.playerClass })
  ),
  raidDate,
});

/** The server doesn't know people yet who are only in this import. */
const addKnown = (raid: LoggedRaid, knownKeys: Set<string>): LoggedRaid => {
  if (raid.status !== "found") {
    return raid;
  }
  const isKnown = ({ name }: Person) => knownKeys.has(toNameKey(name));
  return {
    present: [...raid.present, ...raid.strangers.filter(isKnown)],
    status: "found",
    strangers: raid.strangers.filter((person) => !isKnown(person)),
  };
};

/** A checklist for each ticked date without one. Who was there starts ticked. */
export const getImportChecklists = ({
  awards,
  dates,
  logged,
  recent,
  recordedDates,
  stored,
}: {
  /** From the export, only what is going to be imported. */
  awards: Award[];
  dates: ReadonlySet<string>;
  logged: { raid: LoggedRaid; raidDate: string }[];
  recent: DatePeople[];
  recordedDates: string[];
  stored: StoredAward[];
}) => {
  const people = [
    ...recent,
    ...stored
      .filter(({ removedBy }) => removedBy === null)
      .map((award) => toDatePeople(award.raidDate, award)),
    ...awards.map((award) => toDatePeople(getRaidDate(award.sourceId), award)),
  ];
  const knownKeys = new Set(
    [
      ...people.flatMap((date) => date.people),
      ...logged.flatMap(({ raid }) =>
        raid.status === "found" ? raid.present : []
      ),
    ].map(({ name }) => toNameKey(name))
  );
  return [...dates]
    .filter((raidDate) => !recordedDates.includes(raidDate))
    .map((raidDate) => {
      const raid = logged.find((date) => date.raidDate === raidDate)?.raid;
      const checklist = buildChecklist(
        raidDate,
        people,
        raid ? addKnown(raid, knownKeys) : { status: "off" }
      );
      return {
        checklist,
        entries: checklist.appeared.map(({ name }) => ({
          name,
          status: "present" as const,
        })),
        raidDate,
      };
    });
};
