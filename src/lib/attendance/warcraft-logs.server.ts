import { inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db/index.server";
import { characters } from "#/db/schema";
import type { Env } from "#/lib/env-schema";
import { toNameKey } from "#/lib/name-key";
import type { RaidKey } from "#/lib/raid";

import type { LoggedRaid } from "./checklist";
import type { Report } from "./logged-raid";
import { getRaidPeople, reportSchema } from "./logged-raid";

const host = "https://www.warcraftlogs.com";
const requestTimeoutMs = 8000;
const hourMs = 60 * 60 * 1000;
/** Strangers often fill the group in raids for more people than this. */
const mainRaidSize = 20;

/** A higher limit is refused as too complex. A night has a few logs at most. */
const reportsQuery = `
  query ($guildId: Int!, $from: Float!, $to: Float!) {
    reportData {
      reports(guildID: $guildId, startTime: $from, endTime: $to, limit: 25) {
        data {
          startTime
          masterData { actors(type: "Player") { id name subType } }
          fights(killType: Encounters) { friendlyPlayers size startTime }
        }
      }
    }
  }
`;

const tokenSchema = z.object({ access_token: z.string() });

/** Refused queries are answered with 200 too. */
const errorsSchema = z.object({
  errors: z.array(z.object({ message: z.string() })),
});

const responseSchema = z.object({
  data: z.object({
    reportData: z.object({
      reports: z.object({ data: z.array(reportSchema) }),
    }),
  }),
});

const readJson = async (path: string, init: RequestInit) => {
  const response = await fetch(`${host}${path}`, {
    ...init,
    method: "POST",
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  if (!response.ok) {
    throw new Error(`Warcraft Logs answered ${path} with ${response.status}`);
  }
  const body: unknown = await response.json();
  return body;
};

const fetchToken = async (clientId: string, clientSecret: string) => {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`);
  const body = await readJson("/oauth/token", {
    body: new URLSearchParams({ grant_type: "client_credentials" }),
    headers: { Authorization: `Basic ${credentials.toString("base64")}` },
  });
  return tokenSchema.parse(body).access_token;
};

const fetchReports = async (
  token: string,
  guildId: number,
  raidDate: string
) => {
  const from = Date.parse(raidDate);
  const body = await readJson("/api/v2/client", {
    body: JSON.stringify({
      query: reportsQuery,
      // A raid date goes on past midnight.
      variables: { from, guildId, to: from + 30 * hourMs },
    }),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  const refused = errorsSchema.safeParse(body);
  if (refused.success) {
    throw new Error(
      refused.data.errors.map(({ message }) => message).join(" ")
    );
  }
  return responseSchema.parse(body).data.reportData.reports.data;
};

const readKnownKeys = async (names: string[]) => {
  if (names.length === 0) {
    return new Set<string>();
  }
  const rows = await db
    .select({ nameKey: characters.nameKey })
    .from(characters)
    .where(inArray(characters.nameKey, names.map(toNameKey)));
  return new Set(rows.map(({ nameKey }) => nameKey));
};

const findLoggedRaid = async (
  raid: RaidKey,
  reports: Report[]
): Promise<LoggedRaid> => {
  const people = getRaidPeople(raid, reports);
  if (people.length === 0) {
    return { status: "none" };
  }
  if (raid.instanceSize <= mainRaidSize) {
    return { present: people, status: "found", strangers: [] };
  }
  const known = await readKnownKeys(people.map(({ name }) => name));
  const { present = [], strangers = [] } = Object.groupBy(people, ({ name }) =>
    known.has(toNameKey(name)) ? "present" : "strangers"
  );
  return { present, status: "found", strangers };
};

/** Who was in these raids, from the guild's logs. Never fails an import. */
export const readLoggedRaids = async (
  {
    WARCRAFT_LOGS_CLIENT_ID: clientId,
    WARCRAFT_LOGS_CLIENT_SECRET: clientSecret,
    WARCRAFT_LOGS_GUILD_ID: guildId,
  }: Pick<
    Env,
    | "WARCRAFT_LOGS_CLIENT_ID"
    | "WARCRAFT_LOGS_CLIENT_SECRET"
    | "WARCRAFT_LOGS_GUILD_ID"
  >,
  raids: RaidKey[]
): Promise<{ logged: LoggedRaid; raid: RaidKey }[]> => {
  if (
    clientId === undefined ||
    clientSecret === undefined ||
    guildId === undefined
  ) {
    return raids.map((raid) => ({ logged: { status: "off" }, raid }));
  }
  try {
    const token = await fetchToken(clientId, clientSecret);
    const nights = await Promise.all(
      [...Map.groupBy(raids, ({ raidDate }) => raidDate)].map(
        async ([raidDate, group]) => {
          const reports = await fetchReports(token, guildId, raidDate);
          return await Promise.all(
            group.map(async (raid) => ({
              logged: await findLoggedRaid(raid, reports),
              raid,
            }))
          );
        }
      )
    );
    return nights.flat();
  } catch (error) {
    console.error("Reading Warcraft Logs failed", error);
    return raids.map((raid) => ({ logged: { status: "unavailable" }, raid }));
  }
};
