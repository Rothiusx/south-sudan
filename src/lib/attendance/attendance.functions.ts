import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";
import { env } from "#/lib/env.server";

import {
  readAttendanceContext,
  readAttendanceDates,
  readChecklist,
  saveChecklist,
} from "./attendance.server";
import { attendanceSchema } from "./checklist";
import { readLoggedRaids } from "./warcraft-logs.server";

/** Each date is one request to Warcraft Logs. */
export const loggedDatesPerRequest = 20;

export const getAttendanceContext = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceContext());

export const getAttendanceDates = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceDates());

export const getChecklist = createServerFn()
  .middleware([requireRole("officer", "read")])
  .validator(z.iso.date())
  .handler(async ({ data }) => {
    const [logged] = await readLoggedRaids(env, [data]);
    return await readChecklist(data, logged?.raid ?? { status: "off" });
  });

export const getLoggedRaids = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "read")])
  .validator(z.array(z.iso.date()).max(loggedDatesPerRequest))
  .handler(async ({ data }) => await readLoggedRaids(env, data));

export const updateChecklist = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(attendanceSchema)
  .handler(async ({ context, data }) => {
    await saveChecklist(data, context.user.id);
  });
