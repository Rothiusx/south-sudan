import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "#/lib/access.functions";

import { buttonNameSchema, responseDraftSchema } from "./draft";
import {
  readResponseSettings,
  resetResponses,
  saveResponses,
  setButtonName,
} from "./responses.server";

const version = z.number().int();

export const getResponseSettings = createServerFn()
  .middleware([requireRole("officer", "read")])
  .handler(async () => await readResponseSettings());

export const updateResponses = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(z.object({ draft: responseDraftSchema, version }))
  .handler(
    async ({ context, data }) =>
      await saveResponses(data.draft, data.version, context.user.id)
  );

export const restoreDefaultResponses = createServerFn({ method: "POST" })
  .middleware([requireRole("admin", "write")])
  .validator(z.object({ version }))
  .handler(
    async ({ context, data }) =>
      await resetResponses(data.version, context.user.id)
  );

export const updateButtonName = createServerFn({ method: "POST" })
  .middleware([requireRole("officer", "write")])
  .validator(
    z.object({
      label: buttonNameSchema.nullable(),
      lootedBy: z.string().max(200),
      responseId: z.string().max(200),
      typeCode: z.string().max(200),
    })
  )
  .handler(async ({ context, data }) => {
    await setButtonName(data, context.user.id);
  });
