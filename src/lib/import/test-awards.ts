import type { Award } from "./award";
import { getRaidDate } from "./award";
import type { StoredAward } from "./changes";

// 2026-12-16 21:00 in Prague
const evening = 1_797_451_200;

/** An award as a Player Export has it, `minutes` into the evening. */
export const createAward = (
  minutes: number,
  overrides: Partial<Award> = {}
): Award => ({
  boss: "Test Boss",
  instance: "Example Raid",
  instanceSize: 20,
  isAwardReason: false,
  itemId: 900_001,
  itemName: "Emberforged Greatblade",
  lootedBy: "Aldren Voss",
  note: null,
  player: "Mira Kestrel",
  playerClass: "PALADIN",
  replaced1: null,
  replaced2: null,
  response: "Upgrade",
  responseId: "2",
  sourceId: `${evening + minutes * 60}-0`,
  typeCode: "default",
  votes: 0,
  ...overrides,
});

export const toStored = (
  award: Award,
  removedBy: StoredAward["removedBy"] = null
): StoredAward => ({
  ...award,
  contenders: award.contenders ?? null,
  equipLoc: award.equipLoc ?? null,
  raidDate: getRaidDate(award.sourceId),
  removedBy,
  subType: award.subType ?? null,
  typeCode: award.typeCode ?? null,
  votes: award.votes ?? null,
});
