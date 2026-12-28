import { toNameKey } from "#/lib/name-key";

import type { Award, Contender } from "./award";

/** An award in the database, in the same shape as an exported one. */
export interface StoredAward extends Omit<
  Award,
  | "contenders"
  | "difficultyId"
  | "equipLoc"
  | "mapId"
  | "subType"
  | "typeCode"
  | "votes"
> {
  /** Null when who else wanted it wasn't recorded. */
  contenders: Contender[] | null;
  equipLoc: string | null;
  raidDate: string;
  /**
   * Removed as missing from an export, or by undoing the import that added it.
   */
  removedBy: "import" | "undo" | null;
  subType: string | null;
  typeCode: string | null;
  votes: number | null;
}

const labels = {
  boss: "Recorded boss",
  contenders: "Who else wanted it",
  equipLoc: "Item slot",
  instance: "Instance",
  instanceSize: "Instance size",
  isAwardReason: "Award reason",
  lootedBy: "Looted by",
  note: "Note",
  player: "Winner",
  replaced1: "Replaced item 1",
  replaced2: "Replaced item 2",
  response: "Response",
  responseId: "Button",
  subType: "Item type",
  typeCode: "Button set",
  votes: "Votes",
} as const;

export type ChangedField = keyof typeof labels;

export interface Change {
  after: string;
  before: string;
  field: ChangedField;
  label: string;
}

const isItemLink = (text: string | null) => text?.includes("|Hitem:") ?? false;

const describeContenders = (contenders: Contender[] | null | undefined) =>
  contenders
    ?.map(
      ({ ilvl, name, note, responseId, roll, votes }) =>
        `${toNameKey(name)}: ${JSON.stringify([responseId, ilvl, roll, votes, note])}`
    )
    .toSorted()
    .join("\n");

const isChanged = (field: ChangedField, stored: StoredAward, award: Award) => {
  if (field === "player") {
    return toNameKey(stored.player) !== toNameKey(award.player);
  }
  if (field === "contenders") {
    return (
      award.contenders !== undefined &&
      describeContenders(stored.contenders) !==
        describeContenders(award.contenders)
    );
  }
  if (field === "equipLoc" || field === "subType") {
    // Belongs to the item, so only fill in what is missing.
    return stored[field] === null && (award[field] ?? null) !== null;
  }
  if (field === "replaced1" || field === "replaced2") {
    // JSON only has the name, which must not replace a link with an ID.
    return (
      award[field] !== null &&
      award[field] !== stored[field] &&
      (isItemLink(award[field]) || !isItemLink(stored[field]))
    );
  }
  return award[field] !== undefined && award[field] !== stored[field];
};

const isField = (field: string): field is ChangedField => field in labels;
const fields = Object.keys(labels).filter(isField);

const describe = (value: StoredAward[ChangedField] | undefined) => {
  if (Array.isArray(value)) {
    return String(value.length);
  }
  return value === null || value === undefined || value === ""
    ? "nothing"
    : String(value).replace(/^.*\|h(?<name>\[.+\])\|h.*$/u, "$<name>");
};

/** What importing `award` changes on an award that is already stored. */
export const getChanges = (stored: StoredAward, award: Award): Change[] =>
  fields
    .filter((field) => isChanged(field, stored, award))
    .map((field) => ({
      after: describe(award[field]),
      before: describe(stored[field]),
      field,
      label: labels[field],
    }));
