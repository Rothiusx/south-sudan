import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";
import { importedAttendanceSchema } from "#/lib/attendance/checklist";

import { awardSchema, exportFormats } from "./award";
import {
  deletePermanently,
  finishImport,
  readAwardsOnDates,
  readKnown,
  readRecentImports,
  readRemovedAwards,
  saveAwards,
  startImport,
  undoImport,
} from "./import.server";

/** Keeps requests and responses well below Vercel's 4.5 MB limit. */
export const awardsPerRequest = 200;
export const datesPerRequest = 30;

const importId = z.number().int().positive();
const sourceIds = z.array(awardSchema.shape.sourceId).max(10_000);

export const getKnown = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readKnown());

export const getAwardsOnDates = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "read")])
  .validator(z.array(z.iso.date()).max(datesPerRequest))
  .handler(async ({ data }) => await readAwardsOnDates(data));

export const getRecentImports = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readRecentImports());

export const beginImport = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(z.enum(exportFormats))
  .handler(
    async ({ context, data }) => await startImport(data, context.user.id)
  );

export const importAwards = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(
    z.object({
      awards: z.array(awardSchema).min(1).max(awardsPerRequest),
      importId,
    })
  )
  .handler(async ({ context, data }) => {
    await saveAwards(data.importId, data.awards, context.user.id);
  });

export const completeImport = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(
    z.object({
      attendance: z.array(importedAttendanceSchema).max(500),
      ignore: sourceIds,
      importId,
      remove: sourceIds,
      restore: sourceIds,
    })
  )
  .handler(
    async ({ context, data }) => await finishImport(data, context.user.id)
  );

export const revertImport = createServerFn({ method: "POST" })
  .middleware([requireRole("admin", "write")])
  .validator(importId)
  .handler(async ({ context, data }) => {
    await undoImport(data, context.user.id);
  });

export const getRemovedAwards = createServerFn()
  .middleware([requireRole("admin", "read")])
  .handler(async () => await readRemovedAwards());

export const deleteRemovedAwards = createServerFn({ method: "POST" })
  .middleware([requireRole("admin", "write")])
  .validator(z.array(z.number().int()).min(1).max(10_000))
  .handler(async ({ context, data }) => {
    await deletePermanently(data, context.user.id);
  });
