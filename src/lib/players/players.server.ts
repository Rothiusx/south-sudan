import { asc, eq, isNull, or, inArray } from "drizzle-orm";

import { db } from "#/db/index.server";
import type { Transaction } from "#/db/lock.server";
import { lockWrites } from "#/db/lock.server";
import {
  attendance,
  auditLog,
  awardContenders,
  awards,
  characters,
  players,
} from "#/db/schema";

/** Players with their characters. Leaves out who only had undone loot. */
export const readPlayers = async () => {
  const active = db
    .select({ id: awards.id })
    .from(awards)
    .where(isNull(awards.deletedAt));
  const rows = await db
    .select({
      character: {
        id: characters.id,
        name: characters.name,
        playerClass: characters.class,
      },
      mainCharacterId: players.mainCharacterId,
      name: players.displayName,
      playerId: players.id,
    })
    .from(characters)
    .innerJoin(players, eq(players.id, characters.playerId))
    .where(
      or(
        inArray(
          characters.id,
          db
            .select({ id: awards.characterId })
            .from(awards)
            .where(isNull(awards.deletedAt))
        ),
        inArray(
          characters.id,
          db
            .select({ id: awardContenders.characterId })
            .from(awardContenders)
            .where(inArray(awardContenders.awardId, active))
        ),
        inArray(
          characters.id,
          db.select({ id: attendance.characterId }).from(attendance)
        )
      )
    )
    .orderBy(asc(characters.name));
  return [...Map.groupBy(rows, ({ playerId }) => playerId)]
    .map(([id, group]) => ({
      characters: group.map(({ character, mainCharacterId }) => ({
        ...character,
        isMain: mainCharacterId === null || mainCharacterId === character.id,
      })),
      id,
      name: group[0]?.name ?? "",
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
};

export type PlayerSummary = Awaited<ReturnType<typeof readPlayers>>[number];

const readPlayer = async (tx: Transaction, playerId: number) => {
  const [player] = await tx
    .select()
    .from(players)
    .where(eq(players.id, playerId));
  const own = await tx
    .select({ id: characters.id, name: characters.name })
    .from(characters)
    .where(eq(characters.playerId, playerId))
    .orderBy(asc(characters.id));
  return { own, player };
};

/**
 * After characters moved: a player is named after the main, and one without
 * characters is removed.
 */
const refreshPlayer = async (tx: Transaction, playerId: number) => {
  const { own, player } = await readPlayer(tx, playerId);
  const main = own.find(({ id }) => id === player?.mainCharacterId) ?? own[0];
  await (main
    ? tx
        .update(players)
        .set({ displayName: main.name, mainCharacterId: main.id })
        .where(eq(players.id, playerId))
    : tx.delete(players).where(eq(players.id, playerId)));
};

const describePlayer = async (tx: Transaction, playerId: number) => {
  const { own, player } = await readPlayer(tx, playerId);
  return {
    characters: own.map(({ name }) => name),
    name: player?.displayName ?? null,
  };
};

/** Runs `change` and logs what it did to the player. */
const changePlayer = async (
  tx: Transaction,
  {
    action,
    actor,
    playerId,
  }: { action: string; actor: string; playerId: number },
  change: () => Promise<void>
) => {
  // Makes sure there's a main before anything moves.
  await refreshPlayer(tx, playerId);
  const before = await describePlayer(tx, playerId);
  await change();
  await refreshPlayer(tx, playerId);
  await tx.insert(auditLog).values({
    action,
    actor,
    after: await describePlayer(tx, playerId),
    before,
    entity: `player:${playerId}`,
  });
};

const readCharacter = async (tx: Transaction, characterId: number) => {
  const [character] = await tx
    .select()
    .from(characters)
    .where(eq(characters.id, characterId));
  if (!character) {
    throw new Error("This character doesn't exist anymore.");
  }
  return character;
};

/** Only changes the grouping, never the awards. */
export const linkCharacter = async (
  { characterId, playerId }: { characterId: number; playerId: number },
  actor: string
) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const character = await readCharacter(tx, characterId);
    const { player } = await readPlayer(tx, playerId);
    if (!player) {
      throw new Error("This player doesn't exist anymore.");
    }
    if (character.playerId === playerId) {
      return;
    }
    await changePlayer(tx, { action: "link", actor, playerId }, async () => {
      await tx
        .update(characters)
        .set({ playerId })
        .where(eq(characters.id, characterId));
      await refreshPlayer(tx, character.playerId);
    });
  });
};

export const unlinkCharacter = async (characterId: number, actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const { name, playerId } = await readCharacter(tx, characterId);
    const { own } = await readPlayer(tx, playerId);
    if (own.length === 1) {
      return;
    }
    await changePlayer(tx, { action: "unlink", actor, playerId }, async () => {
      const [added] = await tx
        .insert(players)
        .values({ displayName: name, mainCharacterId: characterId })
        .returning({ id: players.id });
      await tx
        .update(characters)
        .set({ playerId: added?.id })
        .where(eq(characters.id, characterId));
    });
  });
};

export const setMainCharacter = async (characterId: number, actor: string) => {
  await db.transaction(async (tx) => {
    await lockWrites(tx);
    const { playerId } = await readCharacter(tx, characterId);
    await changePlayer(
      tx,
      { action: "set main", actor, playerId },
      async () => {
        await tx
          .update(players)
          .set({ mainCharacterId: characterId })
          .where(eq(players.id, playerId));
      }
    );
  });
};
