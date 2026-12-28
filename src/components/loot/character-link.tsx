import { Link } from "@tanstack/react-router";

import type { Character } from "#/lib/loot/loot.server";
import { getClassColor } from "#/lib/player-class";

export const CharacterLink = ({ character }: { character: Character }) => (
  <Link
    className="underline-offset-4 hover:underline"
    params={{ playerId: String(character.playerId) }}
    style={{ color: getClassColor(character.playerClass) }}
    to="/players/$playerId"
  >
    {character.name}
  </Link>
);
