/**
 * Raids that don't count as a raid attended, because they only take a few
 * minutes after the real one. Their loot still counts. Names are the export's.
 */
export const uncountedInstances: ReadonlySet<string> = new Set([
  "Onyxia's Lair",
]);
