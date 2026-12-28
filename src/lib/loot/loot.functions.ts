import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";

import { correctionSchema, saveCorrection } from "./correction.server";
import {
  readAwardDetails,
  readItem,
  readLoot,
  readPlayer,
} from "./loot.server";

const id = z.number().int();

export const getLoot = createServerFn()
  .middleware([requireRole("member", "read")])
  .handler(async ({ context }) => await readLoot(context.role));

export const getPlayer = createServerFn()
  .middleware([requireRole("member", "read")])
  .validator(id)
  .handler(async ({ context, data }) => await readPlayer(context.role, data));

export const getItem = createServerFn()
  .middleware([requireRole("member", "read")])
  .validator(id)
  .handler(async ({ context, data }) => await readItem(context.role, data));

export const getAwardDetails = createServerFn()
  .middleware([requireRole("member", "read")])
  .validator(id)
  .handler(
    async ({ context, data }) => await readAwardDetails(context.role, data)
  );

export const updateCorrection = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(correctionSchema)
  .handler(async ({ context, data }) => {
    await saveCorrection(data, context.user.id);
  });
