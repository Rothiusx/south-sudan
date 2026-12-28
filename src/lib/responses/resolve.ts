import { toNameKey } from "#/lib/name-key";

/** What the guild calls a response, with the button names that count as it. */
export interface ResponseValue {
  color: string;
  countsAsLoot: boolean;
  id: number;
  name: string;
  names: string[];
  visibleTo: "members" | "officers";
}

export interface PressedButton {
  lootedBy: string | null;
  raidDate: string;
  /** A button number, or a status such as PASS or WAIT. */
  responseId: string;
  typeCode: string | null;
}

export interface WinnerResponse extends PressedButton {
  isAwardReason: boolean;
  response: string;
}

/** What a master looter called a button on one date. */
export interface ButtonLabel {
  label: string;
  lootedBy: string;
  raidDate: string;
  responseId: string;
  typeCode: string;
}

export type ButtonName =
  | { name: string; status: "named" }
  /** The player passed or didn't answer. */
  | { status: "no-request" }
  /** Only the number is known. */
  | { status: "unnamed" };

export type ResolvedResponse =
  | { status: "value"; value: ResponseValue }
  /** The name isn't assigned to a value. */
  | { name: string; status: "unknown" }
  | { status: "no-request" }
  | { button: string; status: "unnamed" };

export const defaultTypeCode = "default";

/** The addon sometimes stores this instead of the button's name. */
const placeholders = new Set(["", "response"]);

export const isPlaceholder = (response: string) =>
  placeholders.has(toNameKey(response));

export const isButtonNumber = (responseId: string) => /^\d+$/u.test(responseId);

const toButtonKey = (
  lootedBy: string,
  typeCode: string | null,
  responseId: string
) => JSON.stringify([lootedBy, typeCode ?? defaultTypeCode, responseId]);

const getDistance = (a: string, b: string) =>
  Math.abs(Date.parse(a) - Date.parse(b));

/**
 * Finds the name of a numbered button. Number 2 means something else for each
 * master looter, so a name is never borrowed from a different one.
 *
 * Item types can have their own buttons. Without names for those, it's the
 * default ones, because that's what the addon shows.
 */
export const createButtonNamer = (labels: ButtonLabel[]) => {
  const byButton = Map.groupBy(labels, (label) =>
    toButtonKey(label.lootedBy, label.typeCode, label.responseId)
  );

  const nameButton = (button: PressedButton): ButtonName => {
    if (!isButtonNumber(button.responseId)) {
      return { status: "no-request" };
    }
    const { lootedBy, responseId, typeCode } = button;
    const candidates =
      lootedBy === null
        ? []
        : (byButton.get(toButtonKey(lootedBy, typeCode, responseId)) ??
          byButton.get(toButtonKey(lootedBy, null, responseId)) ??
          []);
    const [closest] = candidates.toSorted(
      (a, b) =>
        getDistance(a.raidDate, button.raidDate) -
          getDistance(b.raidDate, button.raidDate) ||
        a.raidDate.localeCompare(b.raidDate)
    );
    return closest
      ? { name: closest.label, status: "named" }
      : { status: "unnamed" };
  };

  const nameWinner = (winner: WinnerResponse): ButtonName => {
    const name = winner.response.trim();
    // Award reasons have their own numbers, so only their text means something.
    if (winner.isAwardReason) {
      return name === "" ? { status: "unnamed" } : { name, status: "named" };
    }
    return isButtonNumber(winner.responseId) && !isPlaceholder(name)
      ? { name, status: "named" }
      : nameButton(winner);
  };

  return { nameButton, nameWinner };
};

export const createResolver = (
  values: ResponseValue[],
  labels: ButtonLabel[]
) => {
  const namer = createButtonNamer(labels);
  const byId = new Map(values.map((value) => [value.id, value]));
  const byName = new Map(
    values.flatMap((value) =>
      value.names.map((name) => [toNameKey(name), value] as const)
    )
  );

  const resolve = (
    buttonName: ButtonName,
    button: PressedButton
  ): ResolvedResponse => {
    if (buttonName.status === "no-request") {
      return { status: "no-request" };
    }
    if (buttonName.status === "unnamed") {
      return { button: button.responseId, status: "unnamed" };
    }
    const value = byName.get(toNameKey(buttonName.name));
    return value
      ? { status: "value", value }
      : { name: buttonName.name, status: "unknown" };
  };

  return {
    resolveContender: (button: PressedButton) =>
      resolve(namer.nameButton(button), button),
    /** An officer's correction beats the settings. */
    resolveWinner: (
      winner: WinnerResponse,
      correctedTo: number | null
    ): ResolvedResponse => {
      const corrected =
        correctedTo === null ? undefined : byId.get(correctedTo);
      return corrected
        ? { status: "value", value: corrected }
        : resolve(namer.nameWinner(winner), winner);
    },
  };
};

/** Whether members may know about this. Officers may see everything. */
export const isVisibleToMembers = (resolved: ResolvedResponse) =>
  resolved.status === "value"
    ? resolved.value.visibleTo === "members"
    : resolved.status !== "no-request";

export const getResponseName = (resolved: ResolvedResponse) => {
  switch (resolved.status) {
    case "value": {
      return resolved.value.name;
    }
    case "unknown": {
      return resolved.name;
    }
    case "no-request": {
      return "No request";
    }
    case "unnamed": {
      return `Button ${resolved.button} (unknown)`;
    }
    default: {
      return resolved satisfies never;
    }
  }
};
