import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";

import {
  linkCharacter,
  readPlayers,
  setMainCharacter,
  unlinkCharacter,
} from "./players.server";

const id = z.number().int();

export const getPlayers = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readPlayers());

export const addAlt = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(z.object({ characterId: id, playerId: id }))
  .handler(async ({ context, data }) => {
    await linkCharacter(data, context.user.id);
  });

export const removeAlt = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(id)
  .handler(async ({ context, data }) => {
    await unlinkCharacter(data, context.user.id);
  });

export const chooseMain = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(id)
  .handler(async ({ context, data }) => {
    await setMainCharacter(data, context.user.id);
  });
