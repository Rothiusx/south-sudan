import { eq } from "drizzle-orm";

import { db } from "#/db/index.server";
import { auditLog, settings } from "#/db/schema";

type Settings = Pick<typeof settings.$inferSelect, "contendersVisibleTo">;

const defaults: Settings = { contendersVisibleTo: "members" };

export const readSettings = async (): Promise<Settings> => {
  const [row] = await db
    .select({ contendersVisibleTo: settings.contendersVisibleTo })
    .from(settings);
  return row ?? defaults;
};

export const saveSettings = async (after: Settings, actor: string) => {
  await db.transaction(async (tx) => {
    await tx.insert(settings).values(defaults).onConflictDoNothing();
    const before = await tx.query.settings.findFirst({
      columns: { contendersVisibleTo: true },
    });
    if (before?.contendersVisibleTo === after.contendersVisibleTo) {
      return;
    }
    await tx.update(settings).set(after).where(eq(settings.id, 1));
    await tx
      .insert(auditLog)
      .values({ action: "update", actor, after, before, entity: "settings" });
  });
};
