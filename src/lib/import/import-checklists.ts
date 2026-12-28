import type {
  LoggedRaid,
  Person,
  RaidPeople,
} from "#/lib/attendance/checklist";
import { buildChecklist } from "#/lib/attendance/checklist";
import { toNameKey } from "#/lib/name-key";
import type { RaidKey } from "#/lib/raid";
import { nameRaids, serializeRaid } from "#/lib/raid";

import type { Award } from "./award";
import { getRaidKey } from "./award";
import type { StoredAward } from "./changes";

const toRaidPeople = (award: Award | StoredAward): RaidPeople => ({
  people: [
    { name: award.player, playerClass: award.playerClass },
    ...(award.contenders ?? []),
  ].map(({ name, playerClass }) => ({ name, playerClass })),
  raid: getRaidKey(award),
});

/** The server doesn't know people yet who are only in this import. */
const addKnown = (logged: LoggedRaid, knownKeys: Set<string>): LoggedRaid => {
  if (logged.status !== "found") {
    return logged;
  }
  const isKnown = ({ name }: Person) => knownKeys.has(toNameKey(name));
  return {
    present: [...logged.present, ...logged.strangers.filter(isKnown)],
    status: "found",
    strangers: logged.strangers.filter((person) => !isKnown(person)),
  };
};

/** One for each raid on the ticked dates that has none. Who was there is ticked. */
export const getImportChecklists = ({
  awards,
  dates,
  logged,
  recent,
  recordedRaids,
  stored,
}: {
  /** From the export, only what is going to be imported. */
  awards: Award[];
  dates: ReadonlySet<string>;
  logged: { logged: LoggedRaid; raid: RaidKey }[];
  recent: RaidPeople[];
  recordedRaids: RaidKey[];
  stored: StoredAward[];
}) => {
  const looted = [
    ...stored.filter(({ removedBy }) => removedBy === null),
    ...awards,
  ].map(toRaidPeople);
  const people = [...recent, ...looted];
  const knownKeys = new Set(
    [
      ...people.flatMap((raid) => raid.people),
      ...logged.flatMap(({ logged: found }) =>
        found.status === "found" ? found.present : []
      ),
    ].map(({ name }) => toNameKey(name))
  );
  const logs = new Map(
    logged.map(({ logged: found, raid }) => [serializeRaid(raid), found])
  );
  const recorded = new Set(recordedRaids.map(serializeRaid));
  const raids = new Map(
    looted
      .filter(({ raid }) => dates.has(raid.raidDate))
      .map(({ raid }) => [serializeRaid(raid), raid])
  );
  return nameRaids([...raids.values()])
    .filter((raid) => !recorded.has(serializeRaid(raid)))
    .toSorted((a, b) => b.raidDate.localeCompare(a.raidDate))
    .map(({ name: raidName, ...raid }) => {
      const id = serializeRaid(raid);
      const found = logs.get(id);
      const checklist = buildChecklist(
        raid,
        people,
        found ? addKnown(found, knownKeys) : { status: "off" }
      );
      return {
        checklist,
        entries: checklist.appeared.map(({ name }) => ({
          name,
          status: "present" as const,
        })),
        id,
        name: raidName,
        raid,
      };
    });
};
