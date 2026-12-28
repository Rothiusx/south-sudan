import { sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/** The value from the row that couldn't be inserted. */
export const excluded = (column: PgColumn) =>
  sql`excluded.${sql.identifier(column.name)}`;
