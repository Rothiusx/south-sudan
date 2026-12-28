import { createMiddleware, createServerFn } from "@tanstack/react-start";
import {
  getRequestHeaders,
  setResponseStatus,
} from "@tanstack/react-start/server";

import type { AccessMode, Role } from "./access";
import { getDenial } from "./access";
import { readAccess } from "./access.server";

/** For the page shell. Data must be protected with `requireRole` instead. */
export const getAccess = createServerFn().handler(
  async () => await readAccess(getRequestHeaders())
);

/** Every server function that reads or changes data must use this. */
export const requireRole = (role: Role, mode: AccessMode) =>
  createMiddleware({ type: "function" }).server(async ({ next }) => {
    const access = await readAccess(getRequestHeaders());
    const denial = getDenial(access, role, mode);
    if (denial || access.status !== "granted") {
      setResponseStatus(denial?.statusCode ?? 403);
      throw new Error(denial?.message ?? "You don't have access to this.");
    }
    return await next({ context: { role: access.role, user: access.user } });
  });
