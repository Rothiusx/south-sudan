import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { db } from "#/db/index.server";
import { requireRole } from "#/lib/access.functions";
import { env } from "#/lib/env.server";
import { raidKeySchema } from "#/lib/raid";

import {
  mergeRaid,
  readAttendanceContext,
  readAttendanceRaids,
  readChecklist,
  readRaid,
  saveChecklist,
  splitRaid,
} from "./attendance.server";
import { attendanceSchema } from "./checklist";
import { readLoggedRaids } from "./warcraft-logs.server";

/** Each date is one request to Warcraft Logs. */
export const loggedRaidsPerRequest = 20;

const raidId = z.number().int();

export const getAttendanceContext = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceContext());

export const getAttendanceRaids = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceRaids());

export const getChecklist = createServerFn()
  .middleware([requireRole("officer", "read")])
  .validator(raidId)
  .handler(async ({ data }) => {
    const raid = await readRaid(db, data);
    if (!raid || raid.mergedIntoId !== null) {
      return null;
    }
    const [found] = await readLoggedRaids(env, [raid]);
    return await readChecklist(raid, found?.logged ?? { status: "off" });
  });

export const getLoggedRaids = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "read")])
  .validator(z.array(raidKeySchema).max(loggedRaidsPerRequest))
  .handler(async ({ data }) => await readLoggedRaids(env, data));

export const updateChecklist = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(attendanceSchema)
  .handler(async ({ context, data }) => {
    await saveChecklist(data, context.user.id);
  });

export const mergeRaids = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(z.object({ intoId: raidId, raidId }))
  .handler(async ({ context, data }) => {
    await mergeRaid(data, context.user.id);
  });

export const undoMerge = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(raidId)
  .handler(async ({ context, data }) => {
    await splitRaid(data, context.user.id);
  });
