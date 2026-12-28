import { describe, expect, it } from "vitest";

import { nameRaids } from "./raid";

const createRaid = (instance: string, lootedBy: string) => ({
  instance,
  instanceSize: 20,
  lootedBy,
  raidDate: "2026-12-27",
});

describe(nameRaids, () => {
  it("only names the group when there were several", () => {
    const raids = nameRaids([
      createRaid("Hyjal Summit", "Mira Kestrel"),
      createRaid("Hyjal Summit", ""),
      createRaid("Onyxia's Lair", "Mira Kestrel"),
      { ...createRaid("Hyjal Summit", "Mira Kestrel"), raidDate: "2026-12-16" },
    ]);

    expect(raids.map(({ name }) => name)).toStrictEqual([
      "Hyjal Summit, Mira Kestrel’s group",
      "Hyjal Summit, unknown group",
      "Onyxia's Lair",
      "Hyjal Summit",
    ]);
  });
});
