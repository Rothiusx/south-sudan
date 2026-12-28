import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db/index.server";
import type { Transaction } from "#/db/lock.server";
import { lockWrites } from "#/db/lock.server";
import {
  auditLog,
  awardOverrides,
  awards,
  responseCategories,
} from "#/db/schema";

export const correctionSchema = z.object({
  awardId: z.number().int(),
  /** Keeps the award in the list, but out of the totals. */
  excluded: z.boolean(),
  reason: z.string().trim().max(500),
  /** Null means the response from the export. */
  valueId: z.number().int().nullable(),
});

type Correction = z.infer<typeof correctionSchema>;

const readCorrection = async (tx: Transaction, awardId: number) => {
  const [row] = await tx
    .select({
      excluded: awardOverrides.excluded,
      reason: awardOverrides.reason,
      response: responseCategories.name,
    })
    .from(awardOverrides)
    .leftJoin(
      responseCategories,
      eq(responseCategories.id, awardOverrides.categoryId)
    )
    .where(eq(awardOverrides.awardId, awardId));
  return row ?? { excluded: false, reason: null, response: null };
};

/** Kept apart from the raw award, so importing again can't undo it. */
export const saveCorrection = async (
  { awardId, excluded, reason, valueId }: Correction,
  actor: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const [award] = await tx
      .select({ id: awards.id })
      .from(awards)
      .where(and(eq(awards.id, awardId), isNull(awards.deletedAt)));
    if (!award) {
      throw new Error("This award doesn't exist anymore.");
    }
    const before = await readCorrection(tx, awardId);
    await tx.delete(awardOverrides).where(eq(awardOverrides.awardId, awardId));
    if (excluded || reason !== "" || valueId !== null) {
      await tx.insert(awardOverrides).values({
        awardId,
        categoryId: valueId,
        excluded,
        reason: reason === "" ? null : reason,
        updatedBy: actor,
      });
    }
    const after = await readCorrection(tx, awardId);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await tx.insert(auditLog).values({
        action: "correct",
        actor,
        after,
        before,
        entity: `award:${awardId}`,
      });
    }
  });
};
