import type { DatePeople } from "#/lib/attendance/checklist";
import { buildChecklist } from "#/lib/attendance/checklist";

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

/** A checklist for each ticked date without one. Its winners start ticked. */
export const getImportChecklists = ({
  awards,
  dates,
  recent,
  recordedDates,
  stored,
}: {
  /** From the export, only what is going to be imported. */
  awards: Award[];
  dates: ReadonlySet<string>;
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
  return [...dates]
    .filter((raidDate) => !recordedDates.includes(raidDate))
    .map((raidDate) => {
      const checklist = buildChecklist(raidDate, people);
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
