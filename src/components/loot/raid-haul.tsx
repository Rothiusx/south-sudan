import { Link } from "@tanstack/react-router";
import { useEffect } from "react";

import { CharacterLink } from "#/components/loot/character-link";
import type { LootAward } from "#/lib/loot/loot.server";
import { refreshTooltips } from "#/lib/wowhead";

/** Only an icon. The tooltip is Wowhead's, the link goes to the item's page. */
const HaulItem = ({
  award: { item, response, value },
}: {
  award: LootAward;
}) => {
  useEffect(() => {
    refreshTooltips();
  }, []);

  return (
    <Link
      aria-label={`${item.name}, ${response}`}
      className="item-slot block size-(--slot) transition-transform hover:-translate-y-0.5"
      data-wh-icon-size="large"
      data-wowhead={`item=${item.id}&domain=forever`}
      params={{ itemId: String(item.id) }}
      to="/items/$itemId"
    >
      <span
        aria-hidden
        className="absolute inset-x-1 -bottom-1 z-10 h-1 rounded-full"
        style={{ backgroundColor: value?.color }}
      />
    </Link>
  );
};

/** What everyone took home from one raid. */
export const RaidHaul = ({ awards }: { awards: LootAward[] }) => {
  const winners = [
    ...Map.groupBy(awards, ({ character }) => character.id).values(),
  ].toSorted((a, b) => b.length - a.length);
  return (
    <ul className="flex flex-wrap gap-x-7 gap-y-4 [--slot:2.75rem]">
      {winners.map((received) => {
        const [first] = received;
        return first ? (
          <li
            className="flex flex-col gap-1.5 text-sm"
            key={first.character.id}
          >
            <CharacterLink character={first.character} />
            <span className="flex gap-1.5">
              {received.map((award) => (
                <HaulItem award={award} key={award.id} />
              ))}
            </span>
          </li>
        ) : null;
      })}
    </ul>
  );
};
