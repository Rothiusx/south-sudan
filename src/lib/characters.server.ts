import { inArray } from "drizzle-orm";

import { excluded } from "#/db/excluded";
import type { Transaction } from "#/db/lock.server";
import { characters, players } from "#/db/schema";
import { toNameKey } from "#/lib/name-key";

export interface Person {
  name: string;
  playerClass: string | null;
}

/** New characters get their own player. Returns IDs by name key. */
export const saveCharacters = async (tx: Transaction, people: Person[]) => {
  // Someone can be listed twice, and only once with a class.
  const byKey = new Map<string, Person>();
  for (const { name, playerClass } of people) {
    const key = toNameKey(name);
    byKey.set(key, {
      name: name.trim().normalize("NFC"),
      playerClass: playerClass ?? byKey.get(key)?.playerClass ?? null,
    });
  }
  const keys = [...byKey.keys()];
  const existing = await tx
    .select()
    .from(characters)
    .where(inArray(characters.nameKey, keys));

  // Names typed into an attendance list have no class until they show up in loot
  // or in Warcraft Logs.
  const completed = existing.flatMap((character) => {
    const playerClass = byKey.get(character.nameKey)?.playerClass ?? null;
    return character.class === null && playerClass !== null
      ? [{ ...character, class: playerClass }]
      : [];
  });
  if (completed.length > 0) {
    await tx
      .insert(characters)
      .overridingSystemValue()
      .values(completed)
      .onConflictDoUpdate({
        set: { class: excluded(characters.class) },
        target: characters.id,
      });
  }

  const existingKeys = new Set(existing.map(({ nameKey }) => nameKey));
  const added = [...byKey].filter(([key]) => !existingKeys.has(key));
  if (added.length > 0) {
    const newPlayers = await tx
      .insert(players)
      .values(added.map(([, { name }]) => ({ displayName: name })))
      .returning();
    await tx.insert(characters).values(
      newPlayers.map(({ displayName, id }) => ({
        class: byKey.get(toNameKey(displayName))?.playerClass,
        name: displayName,
        nameKey: toNameKey(displayName),
        playerId: id,
      }))
    );
  }
  const rows = await tx
    .select({ id: characters.id, nameKey: characters.nameKey })
    .from(characters)
    .where(inArray(characters.nameKey, keys));
  return new Map(rows.map(({ id, nameKey }) => [nameKey, id]));
};
