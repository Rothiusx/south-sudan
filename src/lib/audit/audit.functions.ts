import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";

import { readAuditLog } from "./audit.server";

export const getAuditLog = createServerFn()
  .middleware([requireRole("officer", "read")])
  .validator(z.object({ before: z.number().int().optional() }))
  .handler(async ({ data }) => await readAuditLog(data.before));
