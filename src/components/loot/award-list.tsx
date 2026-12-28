import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, History, Info } from "lucide-react";
import { useState } from "react";

import { AwardDetailsPanel } from "#/components/loot/award-details";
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

const AwardRow = ({
  award,
  showDate,
}: {
  award: LootAward;
  showDate: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const { contenderCount } = award;
  const toggle = () => {
    setIsOpen(!isOpen);
  };
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2">
          <ItemLink item={award.item} />
          <ItemPageLink item={award.item} />
          {contenderCount === 0 ? (
            <button
              aria-expanded={isOpen}
              aria-label={`Details of ${award.item.name}`}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
              onClick={toggle}
              title="Details"
              type="button"
            >
              <Info className="size-4" />
            </button>
          ) : null}
        </span>
        <CharacterLink character={award.character} />
        <ResponseLabel {...award} />
        {award.isExcluded ? <Badge variant="outline">Not counted</Badge> : null}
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
      {contenderCount > 0 ? (
        <button
          aria-expanded={isOpen}
          className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1 py-1 text-sm"
          onClick={toggle}
          type="button"
        >
          {isOpen ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
          {contenderCount} {contenderCount === 1 ? "other" : "others"} wanted
          this
        </button>
      ) : null}
      {isOpen ? <AwardDetailsPanel award={award} /> : null}
    </li>
  );
};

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
      <AwardRow award={award} key={award.id} showDate={showDate} />
    ))}
  </ul>
);
