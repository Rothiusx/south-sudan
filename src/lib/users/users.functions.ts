import { createServerFn } from "@tanstack/react-start";

import { requireRole } from "#/lib/access.functions";
import { env } from "#/lib/env.server";

import { readUsers } from "./users.server";

export const getUsers = createServerFn()
  .middleware([requireRole("admin", "read")])
  .handler(async () => await readUsers(env));
