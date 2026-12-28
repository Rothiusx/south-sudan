import { describe, expect, it } from "vitest";

import { parseEnv } from "./env-schema";

const valid = {
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "https://loot.example.com",
  DATABASE_URL: "postgresql://user:password@localhost:5432/loot",
  DISCORD_ADMIN_USER_IDS: "200000000000000001",
  DISCORD_CLIENT_ID: "client",
  DISCORD_CLIENT_SECRET: "secret",
  DISCORD_GUILD_ID: "100000000000000001",
  DISCORD_MEMBER_ROLE_IDS: "300000000000000002, 300000000000000003,",
  DISCORD_OFFICER_ROLE_IDS: "300000000000000001",
};

describe(parseEnv, () => {
  it("splits ID lists", () => {
    expect(parseEnv(valid).DISCORD_MEMBER_ROLE_IDS).toStrictEqual([
      "300000000000000002",
      "300000000000000003",
    ]);
  });

  it.each([
    ["DISCORD_ADMIN_USER_IDS", ""],
    ["DISCORD_OFFICER_ROLE_IDS", "Officer"],
    ["DATABASE_URL", undefined],
  ])("names %s when it is %j", (name, value) => {
    expect(() => parseEnv({ ...valid, [name]: value })).toThrow(name);
  });
});
