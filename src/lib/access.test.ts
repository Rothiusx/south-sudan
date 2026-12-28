import { describe, expect, it } from "vitest";

import type { Access, Role } from "./access";
import { getDenial, roleFromDiscord } from "./access";

const user = { id: "u1", image: null, name: "Mira" };
const granted = (role: Role, readOnly = false): Access => ({
  readOnly,
  role,
  status: "granted",
  user,
});

describe(roleFromDiscord, () => {
  const config = { memberRoleIds: ["m1", "m2"], officerRoleIds: ["o1"] };

  it.each([
    { expected: "officer", roleIds: ["m1", "o1"] },
    { expected: "member", roleIds: ["x", "m2"] },
    { expected: null, roleIds: ["x"] },
    { expected: null, roleIds: [] },
  ])("maps $roleIds to $expected", ({ expected, roleIds }) => {
    expect(roleFromDiscord(roleIds, config)).toBe(expected);
  });
});

describe(getDenial, () => {
  it.each([
    { access: { status: "signed-out" } as const, statusCode: 401 },
    { access: { status: "unavailable" } as const, statusCode: 503 },
    { access: { status: "no-access", user } as const, statusCode: 403 },
    { access: granted("member"), statusCode: 403 },
    { access: granted("officer"), statusCode: undefined },
    { access: granted("admin"), statusCode: undefined },
  ])("officer read: $access.status $access.role", ({ access, statusCode }) => {
    expect(getDenial(access, "officer", "read")?.statusCode).toBe(statusCode);
  });

  it("blocks only writes while roles are stale", () => {
    const access = granted("officer", true);

    expect(getDenial(access, "officer", "read")).toBeNull();
    expect(getDenial(access, "officer", "write")?.statusCode).toBe(503);
  });
});
