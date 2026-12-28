import { Link } from "@tanstack/react-router";
import { History } from "lucide-react";

import { AwardAccordion } from "#/components/loot/award-accordion";
import { CharacterLink } from "#/components/loot/character-link";
import { ItemLink } from "#/components/loot/item-link";
import { ResponseLabel } from "#/components/loot/response-label";
import { Badge } from "#/components/ui/badge";
import type { LootAward } from "#/lib/loot/loot.server";
import { formatRaidDate } from "#/lib/raid-date";

export const ItemPageLink = ({ item }: { item: LootAward["item"] }) => (
  <Link
    aria-label={`Everyone who got or wanted ${item.name}`}
    className="text-muted-foreground hover:text-foreground"
    params={{ itemId: String(item.id) }}
    title="Everyone who got or wanted this"
    to="/items/$itemId"
  >
    <History className="size-4" />
  </Link>
);

/** The same on every page. Dates are only shown outside the loot table. */
export const AwardList = ({
  awards,
  showDate = false,
}: {
  awards: LootAward[];
  showDate?: boolean;
}) => (
  <ul className="divide-y">
    {awards.map((award) => (
      <li className="py-2" key={award.id}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-2">
            <ItemLink item={award.item} />
            <ItemPageLink item={award.item} />
          </span>
          <CharacterLink character={award.character} />
          <ResponseLabel {...award} />
          {award.isExcluded ? (
            <Badge variant="outline">Not counted</Badge>
          ) : null}
          <span className="text-muted-foreground text-sm">
            {[
              showDate ? formatRaidDate(award.raidDate) : null,
              award.item.type,
              award.slot === award.item.type ? null : award.slot,
              award.instance,
            ]
              .filter((part) => part !== null)
              .join(" · ")}
          </span>
        </div>
        <AwardAccordion award={award} />
      </li>
    ))}
  </ul>
);
