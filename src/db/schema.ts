import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

export const visibility = pgEnum("visibility", ["members", "officers"]);
export const attendanceStatus = pgEnum("attendance_status", [
  "present",
  "bench",
]);
export const importFormat = pgEnum("import_format", ["player_export", "json"]);
export const importStatus = pgEnum("import_status", [
  "pending",
  "completed",
  "undone",
]);
export const labelSource = pgEnum("label_source", ["detected", "manual"]);

const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

/** Last known Discord roles per user, so not every request asks Discord. */
export const discordRoles = pgTable("discord_roles", {
  checkedAt: timestamptz("checked_at").notNull(),
  roleIds: text("role_ids").array().notNull(),
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
});

/** One row with guild-wide settings. */
export const settings = pgTable(
  "settings",
  {
    contendersVisibleTo: visibility("contenders_visible_to")
      .notNull()
      .default("members"),
    id: integer("id").primaryKey().default(1),
    /** Goes up with every change, to notice when someone else saved first. */
    responsesVersion: integer("responses_version").notNull().default(0),
  },
  (table) => [check("settings_single_row", sql`${table.id} = 1`)]
);

export const players = pgTable("players", {
  displayName: text("display_name").notNull(),
  id: id(),
  mainCharacterId: integer("main_character_id").references(
    (): AnyPgColumn => characters.id,
    { onDelete: "set null" }
  ),
});

export const characters = pgTable(
  "characters",
  {
    class: text("class"),
    id: id(),
    name: text("name").notNull(),
    /** Trimmed, NFC, lower case. */
    nameKey: text("name_key").notNull().unique(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id),
  },
  (table) => [index("characters_player_id_idx").on(table.playerId)]
);

export const instances = pgTable(
  "instances",
  {
    difficultyId: integer("difficulty_id"),
    id: id(),
    mapId: integer("map_id"),
    name: text("name").notNull(),
    size: integer("size").notNull(),
  },
  (table) => [unique("instances_name_size_unique").on(table.name, table.size)]
);

/**
 * One group in one instance on one night. Two groups in the same instance have
 * different people handing out the loot.
 */
export const raids = pgTable(
  "raids",
  {
    id: id(),
    instanceId: integer("instance_id")
      .notNull()
      .references(() => instances.id),
    /** Who handed out the loot. Empty when the export didn't say. */
    lootedBy: text("looted_by").notNull().default(""),
    /** Set when an officer said it's the same raid. Its loot is over there. */
    mergedIntoId: integer("merged_into_id").references(
      (): AnyPgColumn => raids.id
    ),
    /** Europe/Prague, with a 06:00 cutoff. */
    raidDate: date("raid_date").notNull(),
  },
  (table) => [
    unique("raids_date_instance_looter_unique").on(
      table.raidDate,
      table.instanceId,
      table.lootedBy
    ),
  ]
);

export const attendance = pgTable(
  "attendance",
  {
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id),
    raidId: integer("raid_id")
      .notNull()
      .references(() => raids.id, { onDelete: "cascade" }),
    status: attendanceStatus("status").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.raidId, table.characterId] }),
    index("attendance_character_id_idx").on(table.characterId),
  ]
);

export const items = pgTable("items", {
  equipLoc: text("equip_loc"),
  itemId: integer("item_id").primaryKey(),
  name: text("name").notNull(),
  subType: text("sub_type"),
});

/** Raw values from the export. Corrections go into `award_overrides`. */
export const awards = pgTable(
  "awards",
  {
    awardedAt: timestamptz("awarded_at").notNull(),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id),
    contendersRecorded: boolean("contenders_recorded").notNull().default(false),
    deletedAt: timestamptz("deleted_at"),
    id: id(),
    /** The import that added it. Undoing that import removes it. */
    importId: integer("import_id").references(() => imports.id),
    instanceId: integer("instance_id")
      .notNull()
      .references(() => instances.id),
    isAwardReason: boolean("is_award_reason").notNull(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.itemId),
    lootedBy: text("looted_by"),
    note: text("note"),
    raidId: integer("raid_id")
      .notNull()
      .references(() => raids.id),
    rawResponse: text("raw_response").notNull(),
    recordedBoss: text("recorded_boss"),
    /**
     * Set when an import removed it, and null when undoing one did. Removing it
     * by hand sets the import that added it.
     */
    removedByImportId: integer("removed_by_import_id").references(
      () => imports.id
    ),
    replaced1: text("replaced_1"),
    replaced2: text("replaced_2"),
    /** A button number, or a status such as PASS or WAIT. */
    responseId: text("response_id").notNull(),
    /** The export's `id`: "<unix seconds>-<counter>". */
    sourceId: text("source_id").notNull().unique(),
    /** Only in Player Export, so null means the format didn't provide it. */
    typeCode: text("type_code"),
    votes: integer("votes"),
  },
  (table) => [
    index("awards_raid_id_idx").on(table.raidId),
    index("awards_character_id_idx").on(table.characterId),
    index("awards_item_id_idx").on(table.itemId),
    index("awards_import_id_idx").on(table.importId),
  ]
);

export const awardContenders = pgTable(
  "award_contenders",
  {
    awardId: integer("award_id")
      .notNull()
      .references(() => awards.id, { onDelete: "cascade" }),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id),
    ilvl: doublePrecision("ilvl"),
    note: text("note"),
    rawResponseId: text("raw_response_id").notNull(),
    roll: integer("roll"),
    votes: integer("votes"),
  },
  (table) => [
    primaryKey({ columns: [table.awardId, table.characterId] }),
    index("award_contenders_character_id_idx").on(table.characterId),
  ]
);

export const responseCategories = pgTable("response_categories", {
  color: text("color").notNull(),
  countsAsLoot: boolean("counts_as_loot").notNull().default(true),
  id: id(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull(),
  visibleTo: visibility("visible_to").notNull().default("members"),
});

export const responseNames = pgTable(
  "response_names",
  {
    categoryId: integer("category_id")
      .notNull()
      .references(() => responseCategories.id),
    id: id(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull().unique(),
  },
  (table) => [index("response_names_category_id_idx").on(table.categoryId)]
);

export const awardOverrides = pgTable("award_overrides", {
  awardId: integer("award_id")
    .primaryKey()
    .references(() => awards.id, { onDelete: "cascade" }),
  categoryId: integer("category_id").references(() => responseCategories.id),
  excluded: boolean("excluded").notNull().default(false),
  reason: text("reason"),
  updatedBy: text("updated_by").references(() => user.id, {
    onDelete: "set null",
  }),
});

export const ignoredAwards = pgTable("ignored_awards", {
  sourceId: text("source_id").primaryKey(),
});

/** What someone's loot buttons were called that night, in all their raids. */
export const buttonLabels = pgTable(
  "button_labels",
  {
    label: text("label").notNull(),
    lootedBy: text("looted_by").notNull(),
    raidDate: date("raid_date").notNull(),
    responseId: text("response_id").notNull(),
    source: labelSource("source").notNull(),
    typeCode: text("type_code").notNull().default("default"),
  },
  (table) => [
    primaryKey({
      columns: [
        table.raidDate,
        table.lootedBy,
        table.typeCode,
        table.responseId,
      ],
    }),
  ]
);

export const imports = pgTable("imports", {
  counts: jsonb("counts").$type<Record<string, number>>().notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  createdBy: text("created_by").references(() => user.id, {
    onDelete: "set null",
  }),
  format: importFormat("format").notNull(),
  id: id(),
  status: importStatus("status").notNull(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    action: text("action").notNull(),
    actor: text("actor").references(() => user.id, { onDelete: "set null" }),
    after: jsonb("after"),
    at: timestamptz("at").notNull().defaultNow(),
    before: jsonb("before"),
    entity: text("entity").notNull(),
    id: id(),
  },
  (table) => [index("audit_log_at_idx").on(table.at)]
);
