import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "./access.functions";
import { readSettings, saveSettings } from "./settings.server";

export const getSettings = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readSettings());

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(z.object({ contendersVisibleTo: z.enum(["members", "officers"]) }))
  .handler(async ({ context, data }) => {
    await saveSettings(data, context.user.id);
  });
