import { ImportTextError } from "./errors";

export type LuaTable = Map<string | number | boolean, LuaValue>;
export type LuaValue = string | number | boolean | null | LuaTable;

interface Token {
  data: string;
  type: string;
}

const cutOff = () =>
  new ImportTextError("The export looks cut off. Copy it again.");
const damaged = () =>
  new ImportTextError("The export looks damaged. Copy it again.");

const specialEscapes: Record<string, string> = {
  "{": "\u007F",
  "|": "~",
  "}": "^",
  z: "\u001E",
};

const unescape = (text: string) =>
  text.replaceAll(/~(?<escaped>.?)/gsu, (_match, escaped: string) => {
    const special = specialEscapes[escaped];
    if (special !== undefined) {
      return special;
    }
    const code = (escaped.codePointAt(0) ?? 0) - 64;
    if (code < 0 || code > 32) {
      throw damaged();
    }
    return String.fromCodePoint(code);
  });

const parseNumber = (text: string) => {
  const value = text === "" ? Number.NaN : Number(text);
  if (!Number.isFinite(value)) {
    throw damaged();
  }
  return value;
};

const tokenize = (input: string): Token[] => {
  const text = input
    .replaceAll("||", "|")
    // Line breaks and spaces only come from copying. Real ones are escaped.
    .replaceAll(/[\p{Cc}\s\uFEFF]/gu, "");
  if (!text.startsWith("^1")) {
    throw new ImportTextError("This isn't a Player Export. Copy it again.");
  }
  return [...text.matchAll(/\^(?<type>.?)(?<data>[^^]*)/gsu)].map(
    ({ groups }) => ({ data: groups?.data ?? "", type: groups?.type ?? "" })
  );
};

/** Reads AceSerializer-3.0 text, the format of RCLootCouncil's Player Export. */
export const deserialize = (input: string): LuaValue => {
  const tokens = tokenize(input);
  let position = 0;

  const takeToken = () => {
    const token = tokens[position];
    if (!token || token.type === "") {
      throw cutOff();
    }
    position += 1;
    return token;
  };

  const readTable = (): LuaTable => {
    const table: LuaTable = new Map();
    while (tokens[position]?.type !== "t") {
      const key = readValue(takeToken());
      if (key === null || key instanceof Map) {
        throw damaged();
      }
      if (tokens[position]?.type === "t") {
        throw damaged();
      }
      table.set(key, readValue(takeToken()));
    }
    position += 1;
    return table;
  };

  const readValue = ({ data, type }: Token): LuaValue => {
    switch (type) {
      case "S": {
        return unescape(data);
      }
      case "N": {
        return parseNumber(data);
      }
      case "F": {
        const exponent = takeToken();
        if (exponent.type !== "f") {
          throw damaged();
        }
        return parseNumber(data) * 2 ** parseNumber(exponent.data);
      }
      case "B": {
        return true;
      }
      case "b": {
        return false;
      }
      case "Z": {
        return null;
      }
      case "T": {
        return readTable();
      }
      case "^": {
        throw cutOff();
      }
      default: {
        throw damaged();
      }
    }
  };

  const header = takeToken();
  if (header.type !== "1" || header.data !== "") {
    throw damaged();
  }
  const value = readValue(takeToken());
  const end = takeToken();
  if (end.type !== "^" || end.data !== "" || position !== tokens.length) {
    throw damaged();
  }
  return value;
};
