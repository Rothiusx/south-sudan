import { z } from "zod";

import { toNameKey } from "#/lib/name-key";

import { deserialize } from "./ace-serializer";
import type { Award, ExportFormat } from "./award";
import { awardSchema } from "./award";
import { ImportTextError } from "./errors";

export interface ParsedExport {
  awards: Award[];
  format: ExportFormat;
  /** Entries left out because a required part is missing or their ID repeats. */
  unreadable: number;
}

/** "Hyjal Summit-20 Player" -> name and size. The word after it is localised. */
const parseInstance = (text: string) => {
  const match = /^(?<name>.+)-(?<size>\d+)\D*$/u.exec(text);
  return {
    instance: match?.groups?.name ?? text,
    instanceSize: Number(match?.groups?.size ?? 0),
  };
};

const optionalText = z
  .union([z.string(), z.boolean(), z.null()])
  .optional()
  .transform((value) =>
    typeof value === "string" && value.trim() !== "" ? value : null
  );
const optionalNumber = z
  .number()
  .optional()
  .transform((value) => value ?? null);
const responseId = z.union([z.string(), z.number()]).transform(String);

const jsonEntrySchema = z
  .object({
    boss: optionalText,
    class: optionalText,
    equipLoc: optionalText,
    gear1: optionalText,
    gear2: optionalText,
    id: z.string(),
    instance: z.string(),
    isAwardReason: z.union([z.boolean(), z.stringbool()]),
    itemID: z.number(),
    itemName: z.string(),
    note: optionalText,
    owner: optionalText,
    player: z.string(),
    response: z.string(),
    responseID: responseId,
    subType: optionalText,
    votes: z.number().optional(),
  })
  .transform((entry) => ({
    ...parseInstance(entry.instance),
    boss: entry.boss,
    equipLoc: entry.equipLoc,
    isAwardReason: entry.isAwardReason,
    itemId: entry.itemID,
    itemName: entry.itemName,
    lootedBy: entry.owner,
    note: entry.note,
    player: entry.player,
    playerClass: entry.class,
    replaced1: entry.gear1,
    replaced2: entry.gear2,
    response: entry.response,
    responseId: entry.responseID,
    sourceId: entry.id,
    subType: entry.subType,
    votes: entry.votes,
  }));

/** Lua tables are maps. Only the listed keys are read from them. */
const luaObject = <T extends z.ZodRawShape>(shape: T) =>
  z.preprocess(
    (value): unknown =>
      value instanceof Map ? Object.fromEntries(value) : value,
    z.object(shape)
  );

const sessionResponseSchema = luaObject({
  class: optionalText,
  ilvl: optionalNumber,
  note: optionalText,
  // Missing for the winner.
  response: responseId.default(""),
  roll: optionalNumber,
  votes: optionalNumber,
});

const playerExportEntrySchema = luaObject({
  boss: optionalText,
  class: optionalText,
  difficultyID: z.number().optional(),
  id: z.string(),
  instance: z.string(),
  isAwardReason: z.boolean().optional(),
  itemReplaced1: optionalText,
  itemReplaced2: optionalText,
  lootWon: z.string(),
  mapID: z.number().optional(),
  note: optionalText,
  owner: optionalText,
  player: z.string(),
  response: z.string(),
  responseID: responseId,
  sessionResponses: z.map(z.string(), sessionResponseSchema).optional(),
  typeCode: z.string().optional(),
  votes: z.number().optional(),
}).transform((entry) => ({
  ...parseInstance(entry.instance),
  boss: entry.boss,
  // The winner is in here too, but only with item level and roll.
  contenders:
    entry.sessionResponses &&
    [...entry.sessionResponses]
      .filter(([name]) => toNameKey(name) !== toNameKey(entry.player))
      .map(([name, response]) => {
        const { class: playerClass, response: button, ...rest } = response;
        return { ...rest, name, playerClass, responseId: button };
      }),
  difficultyId: entry.difficultyID,
  isAwardReason: entry.isAwardReason ?? false,
  itemId: Number(/Hitem:(?<id>\d+)/u.exec(entry.lootWon)?.groups?.id),
  itemName: /\|h\[(?<name>.+)\]\|h/u.exec(entry.lootWon)?.groups?.name,
  lootedBy: entry.owner,
  mapId: entry.mapID,
  note: entry.note,
  player: entry.player,
  playerClass: entry.class,
  replaced1: entry.itemReplaced1,
  replaced2: entry.itemReplaced2,
  response: entry.response,
  responseId: entry.responseID,
  sourceId: entry.id,
  typeCode: entry.typeCode ?? "default",
  votes: entry.votes,
}));

const collect = (
  format: ExportFormat,
  entries: unknown[],
  entrySchema: z.ZodType
): ParsedExport => {
  const bySourceId = new Map<string, Award>();
  for (const entry of entries) {
    const award = awardSchema.safeParse(entrySchema.safeParse(entry).data);
    if (award.success && !bySourceId.has(award.data.sourceId)) {
      bySourceId.set(award.data.sourceId, award.data);
    }
  }
  if (bySourceId.size === 0) {
    throw new ImportTextError("There are no awards in this export.");
  }
  return {
    awards: [...bySourceId.values()].toSorted((a, b) =>
      a.sourceId.localeCompare(b.sourceId, "en", { numeric: true })
    ),
    format,
    unreadable: entries.length - bySourceId.size,
  };
};

const parseJson = (text: string) => {
  let entries: unknown;
  try {
    entries = JSON.parse(text);
  } catch {
    throw new ImportTextError(
      "The export looks cut off or damaged. Copy it again."
    );
  }
  return collect("json", z.array(z.unknown()).parse(entries), jsonEntrySchema);
};

const parsePlayerExport = (text: string) => {
  const players = deserialize(text);
  if (!(players instanceof Map)) {
    throw new ImportTextError("This isn't a Player Export. Copy it again.");
  }
  const entries = [...players].flatMap(([player, awards]) =>
    awards instanceof Map
      ? [...awards.values()].map((entry) =>
          entry instanceof Map ? new Map([...entry, ["player", player]]) : null
        )
      : [null]
  );
  return collect("player_export", entries, playerExportEntrySchema);
};

/** Reads either RCLootCouncil format. Throws `ImportTextError` if it can't. */
export const parseExport = (input: string): ParsedExport => {
  const text = input.replace(/^\uFEFF/u, "").trim();
  if (text.startsWith("[")) {
    return parseJson(text);
  }
  if (text.startsWith("^")) {
    return parsePlayerExport(text);
  }
  throw new ImportTextError(
    "This isn't a RCLootCouncil export. Paste a Player Export or a JSON export."
  );
};
