import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "#/db/index.server";
import * as schema from "#/db/schema";
import { saveCharacters } from "#/lib/characters.server";

import type { Report } from "./logged-raid";
import { getRaidPeople } from "./logged-raid";
import { readLoggedRaids } from "./warcraft-logs.server";

vi.mock(import("#/db/index.server"));

const raidDate = "2026-12-27";
const config = {
  WARCRAFT_LOGS_CLIENT_ID: "client",
  WARCRAFT_LOGS_CLIENT_SECRET: "secret",
  WARCRAFT_LOGS_GUILD_ID: 1,
};

const start = Date.parse("2026-12-27T20:00:00Z");
const hour = 60 * 60 * 1000;

const report: Report = {
  fights: [
    { friendlyPlayers: [1, 2], size: 20, startTime: 0 },
    // Past midnight in Prague, but still the same night.
    { friendlyPlayers: [1, 3, 4], size: 40, startTime: 4 * hour },
    { friendlyPlayers: [5], size: 5, startTime: hour },
    { friendlyPlayers: [6], size: 20, startTime: 24 * hour },
  ],
  masterData: {
    actors: [
      { id: 1, name: "Mira Kestrel", subType: "Paladin" },
      { id: 2, name: "Aldren Voss", subType: "Rogue" },
      { id: 3, name: "Tiny Kestrel", subType: "Mage" },
      { id: 4, name: "Passing Stranger", subType: "Unknown" },
      { id: 5, name: "Dungeon Friend", subType: "Priest" },
      { id: 6, name: "Next Night", subType: "Priest" },
      { id: 7, name: "Walked By", subType: "Unknown" },
    ],
  },
  startTime: start,
};

const getNames = (people: { name: string }[]) => people.map(({ name }) => name);

const mockLogs = (reports: unknown, tokenStatus = 200) => {
  const fetchMock = vi.fn<typeof fetch>();
  fetchMock
    .mockResolvedValueOnce(
      Response.json({ access_token: "token" }, { status: tokenStatus })
    )
    .mockResolvedValue(
      Response.json({ data: { reportData: { reports: { data: reports } } } })
    );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("attendance from Warcraft Logs", () => {
  beforeEach(async () => {
    await db.delete(schema.characters);
    await db.delete(schema.players);
    vi.spyOn(console, "error").mockReturnValue();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("only counts boss fights in raids on that night", () => {
    const { larger, main } = getRaidPeople(raidDate, [report]);

    expect(getNames(main)).toStrictEqual(["Mira Kestrel", "Aldren Voss"]);
    expect(getNames(larger)).toStrictEqual([
      "Mira Kestrel",
      "Tiny Kestrel",
      "Passing Stranger",
    ]);
  });

  it("joins several logs of the same night", () => {
    const second = {
      ...report,
      fights: [{ friendlyPlayers: [1, 7], size: 20, startTime: 0 }],
    };
    const { main } = getRaidPeople(raidDate, [report, second]);

    expect(main).toStrictEqual([
      { name: "Mira Kestrel", playerClass: "PALADIN" },
      { name: "Aldren Voss", playerClass: "ROGUE" },
      { name: "Walked By", playerClass: null },
    ]);
  });

  it("only takes known people from a larger raid", async () => {
    await db.transaction(async (tx) => {
      await saveCharacters(tx, [{ name: "tiny kestrel", playerClass: null }]);
    });
    mockLogs([report]);

    await expect(readLoggedRaids(config, [raidDate])).resolves.toStrictEqual([
      {
        raid: {
          present: [
            { name: "Mira Kestrel", playerClass: "PALADIN" },
            { name: "Aldren Voss", playerClass: "ROGUE" },
            { name: "Tiny Kestrel", playerClass: "MAGE" },
          ],
          status: "found",
          strangers: [{ name: "Passing Stranger", playerClass: null }],
        },
        raidDate,
      },
    ]);
  });

  it("says when there is no log, no key or no answer", async () => {
    mockLogs([]);

    await expect(readLoggedRaids(config, [raidDate])).resolves.toMatchObject([
      { raid: { status: "none" } },
    ]);

    mockLogs([], 401);

    await expect(readLoggedRaids(config, [raidDate])).resolves.toMatchObject([
      { raid: { status: "unavailable" } },
    ]);

    const unused = mockLogs([]);

    await expect(
      readLoggedRaids({ ...config, WARCRAFT_LOGS_CLIENT_ID: undefined }, [
        raidDate,
      ])
    ).resolves.toMatchObject([{ raid: { status: "off" } }]);
    expect(unused).not.toHaveBeenCalled();
  });
});
