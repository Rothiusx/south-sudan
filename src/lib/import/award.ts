import { z } from "zod";

import type { RaidKey } from "#/lib/raid";
import { toRaidDate } from "#/lib/raid-date";

const shortText = z.string().trim().max(200);
const nullableText = z.string().max(1000).nullable();
const nullableNumber = z.number().nullable();

const contenderSchema = z.object({
  ilvl: nullableNumber,
  name: shortText.min(1),
  note: nullableText,
  playerClass: shortText.nullable(),
  responseId: shortText,
  roll: z.number().int().nullable(),
  votes: z.number().int().nullable(),
});

/**
 * One award from an export. A missing optional field means that the format
 * doesn't provide it, so it must not change what is already stored.
 */
export const awardSchema = z.object({
  boss: shortText.nullable(),
  contenders: z.array(contenderSchema).max(100).optional(),
  difficultyId: z.number().int().optional(),
  equipLoc: shortText.nullable().optional(),
  instance: shortText.min(1),
  instanceSize: z.number().int().min(0).max(100),
  isAwardReason: z.boolean(),
  itemId: z.number().int().positive(),
  itemName: shortText.min(1),
  lootedBy: shortText.nullable(),
  mapId: z.number().int().optional(),
  note: nullableText,
  player: shortText.min(1),
  playerClass: shortText.nullable(),
  replaced1: nullableText,
  replaced2: nullableText,
  response: shortText,
  /** A button number, or a status such as PASS or WAIT. */
  responseId: shortText,
  /** "<unix seconds>-<counter>" */
  sourceId: z.string().regex(/^\d{10}-\d{1,6}$/u),
  subType: shortText.nullable().optional(),
  typeCode: shortText.optional(),
  votes: z.number().int().optional(),
});

export type Award = z.infer<typeof awardSchema>;
export type Contender = z.infer<typeof contenderSchema>;

export const exportFormats = ["player_export", "json"] as const;
export type ExportFormat = (typeof exportFormats)[number];

/** `date` and `time` in the export are imprecise, so use the ID instead. */
export const getAwardedAt = (sourceId: string) =>
  new Date(Number(sourceId.split("-")[0]) * 1000);

export const getRaidDate = (sourceId: string) =>
  toRaidDate(getAwardedAt(sourceId));

export const getRaidKey = ({
  instance,
  instanceSize,
  lootedBy,
  sourceId,
}: Pick<
  Award,
  "instance" | "instanceSize" | "lootedBy" | "sourceId"
>): RaidKey => ({
  instance,
  instanceSize,
  lootedBy: lootedBy ?? "",
  raidDate: getRaidDate(sourceId),
});
