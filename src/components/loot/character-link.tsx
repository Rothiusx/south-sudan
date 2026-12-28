import { Link } from "@tanstack/react-router";

import { ClassIcon } from "#/components/class-icon";
import type { Character } from "#/lib/loot/loot.server";
import { getClassColor } from "#/lib/player-class";

export const CharacterLink = ({ character }: { character: Character }) => (
  <Link
    className="inline-flex min-w-0 items-center gap-2 underline-offset-4 hover:underline"
    params={{ playerId: String(character.playerId) }}
    style={{ color: getClassColor(character.playerClass) }}
    to="/players/$playerId"
  >
    <ClassIcon className="size-5" playerClass={character.playerClass} />
    <span className="truncate">{character.name}</span>
  </Link>
);
