import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { db } from "#/db/index.server";

import { env } from "./env.server";

export const auth = betterAuth({
  account: {
    accountLinking: { enabled: false },
    encryptOAuthTokens: true,
  },
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg" }),
  // Must stay the last plugin.
  plugins: [tanstackStartCookies()],
  secret: env.BETTER_AUTH_SECRET,
  socialProviders: {
    discord: {
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
      disableDefaultScope: true,
      // We don't request the email scope, but Better Auth needs a unique email.
      mapProfileToUser: (profile) => ({
        email: `${profile.id}@discord.invalid`,
        emailVerified: false,
      }),
      overrideUserInfoOnSignIn: true,
      scope: ["identify", "guilds.members.read"],
    },
  },
});
