import { describe, expect, it, vi } from "vitest";

import type { MemberRoles } from "./discord.server";
import type { CachedRoles, RoleStore } from "./role-lookup";
import { lookUpRoles } from "./role-lookup";

const now = new Date("2026-12-28T12:00:00Z");
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000);

const lookUp = async (
  cachedMinutesAgo: number | null,
  fetched: MemberRoles
) => {
  const cached: CachedRoles | undefined =
    cachedMinutesAgo === null
      ? undefined
      : { checkedAt: minutesAgo(cachedMinutesAgo), roleIds: ["old"] };
  const store = {
    clear: vi.fn<RoleStore["clear"]>(),
    read: vi.fn<RoleStore["read"]>().mockResolvedValue(cached),
    write: vi.fn<RoleStore["write"]>(),
  };
  const fetchRoles = vi.fn<() => Promise<MemberRoles>>();
  fetchRoles.mockResolvedValue(fetched);
  const result = await lookUpRoles("u1", store, fetchRoles, now);
  return { fetchRoles, result, store };
};

const found: MemberRoles = { roleIds: ["new"], status: "found" };

describe(lookUpRoles, () => {
  it("uses the cache for 5 minutes without asking Discord", async () => {
    const { fetchRoles, result } = await lookUp(4, found);

    expect(result).toStrictEqual({
      roleIds: ["old"],
      stale: false,
      status: "found",
    });
    expect(fetchRoles).not.toHaveBeenCalled();
  });

  it("refreshes and saves after 5 minutes", async () => {
    const { result, store } = await lookUp(5, found);

    expect(result).toStrictEqual({
      roleIds: ["new"],
      stale: false,
      status: "found",
    });
    expect(store.write).toHaveBeenCalledExactlyOnceWith("u1", {
      checkedAt: now,
      roleIds: ["new"],
    });
  });

  it("falls back to stale roles for an hour when Discord is down", async () => {
    const { result, store } = await lookUp(59, { status: "unavailable" });

    expect(result).toStrictEqual({
      roleIds: ["old"],
      stale: true,
      status: "found",
    });
    expect(store.write).not.toHaveBeenCalled();
  });

  it.each([60, null])(
    "has no fallback with a cache age of %s minutes",
    async (age) => {
      const { result } = await lookUp(age, { status: "unavailable" });

      expect(result).toStrictEqual({ status: "unavailable" });
    }
  );

  it("forgets the roles when Discord refuses the token", async () => {
    const { result, store } = await lookUp(10, { status: "unauthorized" });

    expect(result).toStrictEqual({ status: "unauthorized" });
    expect(store.clear).toHaveBeenCalledExactlyOnceWith("u1");
  });
});
