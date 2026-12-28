import { and, eq } from "drizzle-orm";

import { account } from "#/db/auth-schema";
import { db } from "#/db/index.server";
import { discordRoles } from "#/db/schema";

import type { Access } from "./access";
import { roleFromDiscord } from "./access";
import { auth } from "./auth.server";
import type { MemberRoles } from "./discord.server";
import { fetchMemberRoles } from "./discord.server";
import { env } from "./env.server";
import type { RoleStore } from "./role-lookup";
import { lookUpRoles } from "./role-lookup";

const roleStore: RoleStore = {
  clear: async (userId) => {
    await db.delete(discordRoles).where(eq(discordRoles.userId, userId));
  },
  read: async (userId) => {
    const [row] = await db
      .select()
      .from(discordRoles)
      .where(eq(discordRoles.userId, userId));
    return row;
  },
  write: async (userId, roles) => {
    await db
      .insert(discordRoles)
      .values({ userId, ...roles })
      .onConflictDoUpdate({ set: roles, target: discordRoles.userId });
  },
};

// Parallel requests share one check. Discord refresh tokens only work once, so
// two refreshes at the same time would sign the user out.
const pendingChecks = new Map<string, Promise<MemberRoles>>();

const fetchRolesOnce = async (userId: string, accountId: string) => {
  const pending = pendingChecks.get(userId);
  if (pending) {
    return await pending;
  }
  const check = fetchMemberRoles(userId, accountId);
  pendingChecks.set(userId, check);
  try {
    return await check;
  } finally {
    pendingChecks.delete(userId);
  }
};

export const readAccess = async (headers: Headers): Promise<Access> => {
  const session = await auth.api.getSession({ headers });
  if (!session) {
    return { status: "signed-out" };
  }
  const [discordAccount] = await db
    .select({ discordId: account.accountId, id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, session.user.id),
        eq(account.providerId, "discord")
      )
    );
  if (!discordAccount) {
    return { status: "signed-out" };
  }

  const user = {
    id: session.user.id,
    image: session.user.image ?? null,
    name: session.user.name,
  };
  // Admins come from the env var, so Discord roles or downtime don't matter.
  if (env.DISCORD_ADMIN_USER_IDS.includes(discordAccount.discordId)) {
    return { readOnly: false, role: "admin", status: "granted", user };
  }

  const lookup = await lookUpRoles(
    user.id,
    roleStore,
    async () => await fetchRolesOnce(user.id, discordAccount.id)
  );
  if (lookup.status === "unauthorized") {
    return { status: "signed-out" };
  }
  if (lookup.status === "unavailable") {
    return { status: "unavailable" };
  }
  const role = roleFromDiscord(lookup.roleIds, {
    memberRoleIds: env.DISCORD_MEMBER_ROLE_IDS,
    officerRoleIds: env.DISCORD_OFFICER_ROLE_IDS,
  });
  return role
    ? { readOnly: lookup.stale, role, status: "granted", user }
    : { status: "no-access", user };
};
