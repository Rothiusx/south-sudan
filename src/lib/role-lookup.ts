import type { MemberRoles } from "./discord.server";

const minuteMs = 60_000;
const freshForMs = 5 * minuteMs;
const usableForMs = 60 * minuteMs;

export interface CachedRoles {
  checkedAt: Date;
  roleIds: string[];
}

export interface RoleStore {
  clear: (userId: string) => Promise<void>;
  read: (userId: string) => Promise<CachedRoles | undefined>;
  write: (userId: string, roles: CachedRoles) => Promise<void>;
}

export type RoleLookup =
  | { status: "found"; roleIds: string[]; stale: boolean }
  | { status: "unauthorized" }
  | { status: "unavailable" };

/**
 * Uses cached roles for 5 minutes. When Discord is down, the last known roles
 * stay usable for an hour, marked as stale.
 */
export const lookUpRoles = async (
  userId: string,
  store: RoleStore,
  fetchRoles: () => Promise<MemberRoles>,
  now = new Date()
): Promise<RoleLookup> => {
  const cached = await store.read(userId);
  const age = cached
    ? now.getTime() - cached.checkedAt.getTime()
    : Number.POSITIVE_INFINITY;
  if (cached && age < freshForMs) {
    return { roleIds: cached.roleIds, stale: false, status: "found" };
  }

  const result = await fetchRoles();
  if (result.status === "found") {
    await store.write(userId, { checkedAt: now, roleIds: result.roleIds });
    return { roleIds: result.roleIds, stale: false, status: "found" };
  }
  if (result.status === "unauthorized") {
    await store.clear(userId);
    return result;
  }
  if (cached && age < usableForMs) {
    return { roleIds: cached.roleIds, stale: true, status: "found" };
  }
  return result;
};
