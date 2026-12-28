import { and, eq, gt, max, sql } from "drizzle-orm";

import { account, session, user } from "#/db/auth-schema";
import { db } from "#/db/index.server";
import { discordRoles } from "#/db/schema";
import { roleFromDiscord } from "#/lib/access";
import type { Env } from "#/lib/env-schema";

type RoleConfig = Pick<
  Env,
  | "DISCORD_ADMIN_USER_IDS"
  | "DISCORD_MEMBER_ROLE_IDS"
  | "DISCORD_OFFICER_ROLE_IDS"
>;

/** Null when Discord never told us, or the user took our access away. */
const getRole = (
  { discordId, roleIds }: { discordId: string; roleIds: string[] | null },
  config: RoleConfig
) => {
  if (config.DISCORD_ADMIN_USER_IDS.includes(discordId)) {
    return "admin";
  }
  if (roleIds === null) {
    return null;
  }
  return (
    roleFromDiscord(roleIds, {
      memberRoleIds: config.DISCORD_MEMBER_ROLE_IDS,
      officerRoleIds: config.DISCORD_OFFICER_ROLE_IDS,
    }) ?? "no access"
  );
};

/** Everyone who ever signed in, whoever was here last first. */
export const readUsers = async (config: RoleConfig, now = new Date()) => {
  const rows = await db
    .select({
      checkedAt: discordRoles.checkedAt,
      discordId: account.accountId,
      firstSignIn: user.createdAt,
      id: user.id,
      isSignedIn: sql<boolean>`coalesce(bool_or(${gt(session.expiresAt, now)}), false)`,
      lastSignIn: user.updatedAt,
      name: user.name,
      roleIds: discordRoles.roleIds,
      sessionRenewedAt: max(session.updatedAt),
    })
    .from(user)
    .innerJoin(
      account,
      and(eq(account.userId, user.id), eq(account.providerId, "discord"))
    )
    .leftJoin(discordRoles, eq(discordRoles.userId, user.id))
    .leftJoin(session, eq(session.userId, user.id))
    .groupBy(user.id, account.id, discordRoles.userId);
  return rows
    .map(
      ({
        checkedAt,
        discordId,
        lastSignIn,
        roleIds,
        sessionRenewedAt,
        ...row
      }) => ({
        ...row,
        // Using the app renews the role after 5 minutes and the session after a
        // day. Admins have no stored role.
        lastSeen: new Date(
          Math.max(
            lastSignIn.getTime(),
            checkedAt?.getTime() ?? 0,
            sessionRenewedAt?.getTime() ?? 0
          )
        ),
        role: getRole({ discordId, roleIds }, config),
      })
    )
    .toSorted((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime());
};
