import { z } from "zod";

const discordId = z
  .string()
  .regex(/^\d{17,20}$/u, "Expected a Discord ID (17 to 20 digits)");

/** Comma-separated Discord IDs. */
const discordIds = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id !== "")
  )
  .pipe(z.array(discordId).min(1));

export const envSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/u }),
  DISCORD_ADMIN_USER_IDS: discordIds,
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_CLIENT_SECRET: z.string().min(1),
  DISCORD_GUILD_ID: discordId,
  DISCORD_MEMBER_ROLE_IDS: discordIds,
  DISCORD_OFFICER_ROLE_IDS: discordIds,
  // Without these, attendance is ticked by hand only.
  WARCRAFT_LOGS_CLIENT_ID: z.string().min(1).optional(),
  WARCRAFT_LOGS_CLIENT_SECRET: z.string().min(1).optional(),
  WARCRAFT_LOGS_GUILD_ID: z.coerce.number().int().positive().optional(),
});

export type Env = z.infer<typeof envSchema>;

export const parseEnv = (source: Record<string, string | undefined>) => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`
    );
  }
  return result.data;
};
