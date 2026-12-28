import { APIError } from "better-auth/api";
import { z } from "zod";

import { auth } from "./auth.server";
import { env } from "./env.server";

const memberSchema = z.object({ roles: z.array(z.string()) });

const requestTimeoutMs = 3000;

export type MemberRoles =
  | { status: "found"; roleIds: string[] }
  /** The user revoked our access, so they have to sign in again. */
  | { status: "unauthorized" }
  | { status: "unavailable" };

const refusedStatuses = new Set([400, 401, 403]);

const isRefusedByDiscord = (error: unknown) => {
  const cause = error instanceof APIError ? error.cause : undefined;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "status" in cause &&
    typeof cause.status === "number" &&
    refusedStatuses.has(cause.status)
  );
};

/** Role IDs in our server. Empty when the user isn't in the server. */
export const fetchMemberRoles = async (
  userId: string,
  accountId: string
): Promise<MemberRoles> => {
  try {
    const { accessToken } = await auth.api.getAccessToken({
      body: { accountId, userId },
    });
    const response = await fetch(
      `https://discord.com/api/v10/users/@me/guilds/${env.DISCORD_GUILD_ID}/member`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(requestTimeoutMs),
      }
    );
    if (response.status === 404) {
      return { roleIds: [], status: "found" };
    }
    if (response.status === 401 || response.status === 403) {
      return { status: "unauthorized" };
    }
    if (!response.ok) {
      return { status: "unavailable" };
    }
    const member = memberSchema.parse(await response.json());
    return { roleIds: member.roles, status: "found" };
  } catch (error) {
    if (isRefusedByDiscord(error)) {
      return { status: "unauthorized" };
    }
    console.error("Discord role check failed", error);
    return { status: "unavailable" };
  }
};
