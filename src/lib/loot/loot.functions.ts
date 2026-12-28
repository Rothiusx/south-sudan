import { createServerFn } from "@tanstack/react-start";

import { requireRole } from "#/lib/access.functions";

import { readLoot } from "./loot.server";

export const getLoot = createServerFn()
  .middleware([requireRole("member", "read")])
  .handler(async ({ context }) => await readLoot(context.role));
