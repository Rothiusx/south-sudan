import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import * as authSchema from "../auth-schema";
import * as appSchema from "../schema";

/** An in-memory Postgres with the real migrations, for tests. */
export const db = drizzle({
  client: new PGlite(),
  schema: { ...authSchema, ...appSchema },
});

await migrate(db, { migrationsFolder: "drizzle" });
