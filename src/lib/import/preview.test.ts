import { describe, expect, it } from "vitest";

import type { Award, ExportFormat } from "./award";
import type { StoredAward } from "./changes";
import type { ImportContext } from "./preview";
import { buildPreview, countSmall, groupByDate } from "./preview";
import { createAward, toStored } from "./test-awards";

const date = "2026-12-16";

const preview = (
  awards: Award[],
  stored: StoredAward[] = [],
  {
    dates = [date],
    format = "player_export",
    ignored = [],
  }: { dates?: string[]; format?: ExportFormat; ignored?: string[] } = {}
) =>
  buildPreview(
    { awards, format, unreadable: 0 },
    {
      ignored,
      knownNameKeys: [],
      stored,
      responseNames: ["Upgrade"],
      uncountedNames: ["Button5"],
    },
    { dates: new Set(dates), includeSmall: false }
  );

const findTwice = (overrides: Partial<Award>) =>
  preview([createAward(0, overrides), createAward(1, overrides)]).repeated;

describe(groupByDate, () => {
  const context: ImportContext = {
    ignored: [],
    knownNameKeys: [],
    stored: [],
    responseNames: ["Upgrade"],
    uncountedNames: ["Button5", "Disenchant"],
  };
  const small = createAward(1, { instance: "Dungeon", instanceSize: 10 });
  const nextDay = createAward(24 * 60);
  const parsed = {
    awards: [createAward(0), small, nextDay],
    format: "json",
    unreadable: 0,
  } as const;

  it("groups by raid date and leaves out small raids", () => {
    const groups = groupByDate(
      { ...parsed, awards: [...parsed.awards] },
      context,
      false
    );

    expect(groups).toStrictEqual([
      {
        count: 1,
        ignored: false,
        raidDate: "2026-12-17",
        raids: ["Example Raid"],
      },
      {
        count: 1,
        ignored: false,
        raidDate: date,
        raids: ["Example Raid"],
      },
    ]);
    expect(countSmall({ ...parsed, awards: [...parsed.awards] })).toBe(1);
  });

  it("remembers dates that were left out before", () => {
    const groups = groupByDate(
      { ...parsed, awards: [...parsed.awards] },
      { ...context, ignored: [nextDay.sourceId] },
      false
    );

    expect(groups.map(({ ignored }) => ignored)).toStrictEqual([true, false]);
  });
});

describe(buildPreview, () => {
  it("sorts awards into new, changed and unchanged", () => {
    const [added, changed, same] = [
      createAward(0),
      createAward(1),
      createAward(2),
    ];
    const result = preview(
      [added, { ...changed, note: "for offspec" }, same],
      [toStored(changed), toStored(same)]
    );

    expect(result.new).toStrictEqual([added]);
    expect(result.changed).toMatchObject([
      { changes: [{ after: "for offspec", before: "nothing", field: "note" }] },
    ]);
    expect(result.unchanged).toBe(1);
  });

  it("ticks a re-award, but nothing else that is missing", () => {
    const old = createAward(0);
    const other = createAward(1, { itemId: 900_002 });
    const result = preview(
      [createAward(5, { player: "Tomáš Dvořák" })],
      [toStored(old), toStored(other)]
    );

    expect(
      result.missing.map(({ looksLikeReaward, stored }) => [
        stored.sourceId,
        looksLikeReaward,
      ])
    ).toStrictEqual([
      [old.sourceId, true],
      [other.sourceId, false],
    ]);
  });

  it("replaces only one old award per new one", () => {
    const result = preview(
      [createAward(5)],
      [toStored(createAward(0)), toStored(createAward(1))]
    );

    expect(
      result.missing.filter(({ looksLikeReaward }) => looksLikeReaward)
    ).toHaveLength(1);
  });

  it("looks for missing awards only where JSON covers the time", () => {
    const stored = [toStored(createAward(0)), toStored(createAward(6))];
    const awards = [createAward(5), createAward(7)];

    expect(preview(awards, stored, { format: "json" }).missing).toHaveLength(1);
    expect(preview(awards, stored).missing).toHaveLength(2);
  });

  it("looks for missing awards only on ticked dates", () => {
    const result = preview([createAward(24 * 60)], [toStored(createAward(0))], {
      dates: ["2026-12-17"],
    });

    expect(result.missing).toStrictEqual([]);
  });

  it("doesn't miss loot of a group that isn't in the export", () => {
    const other = createAward(0, { lootedBy: "Tiny Kestrel" });

    expect(preview([createAward(1)], [toStored(other)]).missing).toStrictEqual(
      []
    );
  });

  it("reports an ID with a different item as a conflict", () => {
    const award = createAward(0);
    const result = preview([{ ...award, itemId: 1 }], [toStored(award)]);

    expect(result.conflicts).toHaveLength(1);
    expect([result.new, result.changed]).toStrictEqual([[], []]);
  });

  it("keeps removed awards removed, unless the import was undone", () => {
    const removed = createAward(0);
    const undone = createAward(1);
    const result = preview(
      [removed, undone],
      [toStored(removed, "import"), toStored(undone, "undo")]
    );

    expect(result.removedEarlier).toHaveLength(1);
    expect(result.new).toStrictEqual([undone]);
  });

  it("remembers new awards from dates that aren't ticked", () => {
    const [known, ignored, added] = [
      createAward(0),
      createAward(1),
      createAward(2),
    ];
    const result = preview([known, ignored, added], [toStored(known)], {
      dates: [],
      ignored: [ignored.sourceId],
    });

    expect(result.ignore).toStrictEqual([added.sourceId]);
  });

  it("finds the same item twice, except disenchants and no request", () => {
    expect(findTwice({})).toHaveLength(1);
    expect(findTwice({ response: "Button5", responseId: "5" })).toStrictEqual(
      []
    );
    expect(findTwice({ response: "Pass", responseId: "PASS" })).toStrictEqual(
      []
    );
  });
});

describe("awarded twice", () => {
  it("keeps the first and only removes what nobody has seen yet", () => {
    const [first, second] = [createAward(0), createAward(1)];

    expect(preview([second, first]).repeated).toStrictEqual([
      { award: second, first, isNew: true },
    ]);
    expect(
      preview([first, second], [toStored(first), toStored(second)]).repeated
    ).toStrictEqual([{ award: second, first, isNew: false }]);
  });
});

describe("unknown button names", () => {
  it("are counted, but not placeholders or people who passed", () => {
    const awards = [
      createAward(0),
      createAward(1, { response: "Greed" }),
      createAward(2, { response: " greed " }),
      createAward(3, { response: "Response" }),
      createAward(4, { response: "Pass", responseId: "PASS" }),
    ];

    expect(preview(awards).unknownResponses).toStrictEqual([
      { count: 2, name: "Greed" },
    ]);
  });
});
