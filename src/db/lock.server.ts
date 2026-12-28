import { sql } from "drizzle-orm";

import type { db } from "./index.server";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Lets imports and response settings change one at a time, because two officers
 * can work at once. Released when the transaction ends.
 */
export const lockWrites = async (tx: Transaction) => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('writes'))`);
};
