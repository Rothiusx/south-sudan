import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";

import {
  readAttendanceContext,
  readAttendanceDates,
  readChecklist,
  saveChecklist,
} from "./attendance.server";
import { attendanceSchema } from "./checklist";

export const getAttendanceContext = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceContext());

export const getAttendanceDates = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readAttendanceDates());

export const getChecklist = createServerFn()
  .middleware([requireRole("officer", "read")])
  .validator(z.iso.date())
  .handler(async ({ data }) => await readChecklist(data));

export const updateChecklist = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(attendanceSchema)
  .handler(async ({ context, data }) => {
    await saveChecklist(data, context.user.id);
  });
