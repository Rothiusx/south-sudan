import { attachDatabasePool } from "@vercel/functions/db-connections";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "#/lib/env.server";

import * as authSchema from "./auth-schema";
import * as appSchema from "./schema";

const pool = new Pool({ connectionString: env.DATABASE_URL });
// Closes idle connections before Vercel suspends the function.
attachDatabasePool(pool);

export const db = drizzle({
  client: pool,
  schema: { ...authSchema, ...appSchema },
});
