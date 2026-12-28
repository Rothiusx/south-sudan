import { beforeEach, describe, expect, it, vi } from "vitest";

import { account, session, user } from "#/db/auth-schema";
import { db } from "#/db/index.server";
import { discordRoles } from "#/db/schema";

import { readUsers } from "./users.server";

vi.mock(import("#/db/index.server"));

const config = {
  DISCORD_ADMIN_USER_IDS: ["discord-admin"],
  DISCORD_MEMBER_ROLE_IDS: ["member-role"],
  DISCORD_OFFICER_ROLE_IDS: ["officer-role"],
};
const now = new Date("2026-12-28T20:00:00Z");
const joined = new Date("2026-12-01T10:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

const addUser = async (
  id: string,
  options: {
    checkedAt?: Date;
    roleIds?: string[];
    sessions?: { expiresAt: Date; updatedAt: Date }[];
  }
) => {
  await db.insert(user).values({
    createdAt: joined,
    email: `${id}@discord.invalid`,
    id,
    name: id,
    updatedAt: joined,
  });
  await db.insert(account).values({
    accountId: `discord-${id}`,
    id,
    providerId: "discord",
    updatedAt: joined,
    userId: id,
  });
  if (options.roleIds && options.checkedAt) {
    await db.insert(discordRoles).values({
      checkedAt: options.checkedAt,
      roleIds: options.roleIds,
      userId: id,
    });
  }
  const sessions = (options.sessions ?? []).map((times, index) => ({
    ...times,
    id: `${id}-${index}`,
    token: `${id}-${index}`,
    userId: id,
  }));
  if (sessions.length > 0) {
    await db.insert(session).values(sessions);
  }
};

describe(readUsers, () => {
  beforeEach(async () => {
    await db.delete(user);
  });

  it("shows roles, and whoever was here last first", async () => {
    const tomorrow = hoursAgo(-24);
    await addUser("admin", {
      sessions: [
        { expiresAt: tomorrow, updatedAt: hoursAgo(5) },
        { expiresAt: tomorrow, updatedAt: hoursAgo(30) },
      ],
    });
    await addUser("officer", {
      checkedAt: hoursAgo(1),
      roleIds: ["member-role", "officer-role"],
      sessions: [{ expiresAt: tomorrow, updatedAt: hoursAgo(9) }],
    });
    await addUser("stranger", { checkedAt: hoursAgo(40), roleIds: [] });
    await addUser("expired", {
      sessions: [{ expiresAt: hoursAgo(1), updatedAt: hoursAgo(200) }],
    });

    const rows = await readUsers(config, now);

    expect(rows).toStrictEqual([
      {
        firstSignIn: joined,
        id: "officer",
        isSignedIn: true,
        lastSeen: hoursAgo(1),
        name: "officer",
        role: "officer",
      },
      {
        firstSignIn: joined,
        id: "admin",
        isSignedIn: true,
        lastSeen: hoursAgo(5),
        name: "admin",
        role: "admin",
      },
      {
        firstSignIn: joined,
        id: "stranger",
        isSignedIn: false,
        lastSeen: hoursAgo(40),
        name: "stranger",
        role: "no access",
      },
      {
        firstSignIn: joined,
        id: "expired",
        isSignedIn: false,
        lastSeen: hoursAgo(200),
        name: "expired",
        role: null,
      },
    ]);
  });
});
