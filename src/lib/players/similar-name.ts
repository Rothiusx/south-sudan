import { toNameKey } from "#/lib/name-key";

const getWords = (name: string) =>
  toNameKey(name)
    .split(" ")
    // Very short words match by accident.
    .filter((word) => word.length > 2);

/** Same first name or surname. Only a hint, an officer decides. */
export const isSimilarName = (a: string, b: string) => {
  const words = new Set(getWords(a));
  return getWords(b).some((word) => words.has(word));
};
