import { desc, eq, lt } from "drizzle-orm";
import { z } from "zod";

import { user } from "#/db/auth-schema";
import { db } from "#/db/index.server";
import { auditLog } from "#/db/schema";
import { readAwardTitles } from "#/lib/loot/loot.server";

const pageSize = 50;

const stateSchema = z.record(z.string(), z.unknown()).nullable().catch(null);

const toText = (value: unknown) => {
  if (value === null || value === undefined || value === "") {
    return "none";
  }
  if (typeof value === "boolean") {
    return value ? "yes" : "no";
  }
  if (Array.isArray(value)) {
    return value.join(", ");
  }
  return typeof value === "string" ? value : JSON.stringify(value);
};

/** The fields that are different, as text. */
const describeChanges = (before: unknown, after: unknown) => {
  const [oldState, newState] = [before, after].map(
    (state) => stateSchema.parse(state) ?? {}
  );
  return Object.keys({ ...oldState, ...newState })
    .map((field) => ({
      field,
      from: toText(oldState?.[field]),
      to: toText(newState?.[field]),
    }))
    .filter(({ from, to }) => from !== to);
};

const getAwardId = (entity: string) => {
  const id = /^award:(?<id>\d+)$/u.exec(entity)?.groups?.id;
  return id === undefined ? null : Number(id);
};

/** Newest changes first. `before` is the ID where the previous page ended. */
export const readAuditLog = async (before?: number) => {
  const rows = await db
    .select({
      action: auditLog.action,
      actor: user.name,
      after: auditLog.after,
      at: auditLog.at,
      before: auditLog.before,
      entity: auditLog.entity,
      id: auditLog.id,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actor))
    .where(before === undefined ? undefined : lt(auditLog.id, before))
    .orderBy(desc(auditLog.id))
    .limit(pageSize + 1);
  const page = rows.slice(0, pageSize);
  const titles = await readAwardTitles(
    page.flatMap(({ entity }) => getAwardId(entity) ?? [])
  );
  return {
    entries: page.map(({ action, actor, after, at, entity, id, ...row }) => {
      const state = stateSchema.parse(row.before) ?? stateSchema.parse(after);
      const name =
        titles.get(getAwardId(entity) ?? 0) ??
        (typeof state?.name === "string" ? state.name : entity);
      return {
        action,
        actor: actor ?? "Deleted user",
        at,
        changes: describeChanges(row.before, after),
        id,
        kind: entity.split(":")[0] ?? entity,
        name,
      };
    }),
    older: rows.length > pageSize ? page.at(-1)?.id : undefined,
  };
};
