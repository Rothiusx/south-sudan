import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronDown, ChevronRight, History, Info } from "lucide-react";
import { useState } from "react";

import { AwardDetailsPanel } from "#/components/loot/award-details";
import { CharacterLink } from "#/components/loot/character-link";
import { ItemSlot } from "#/components/loot/item-link";
import { ResponseLabel } from "#/components/loot/response-label";
import { Badge } from "#/components/ui/badge";
import type { LootAward } from "#/lib/loot/loot.server";
import { formatRaidDate } from "#/lib/raid-date";

export const ItemPageLink = ({ item }: { item: LootAward["item"] }) => (
  <Link
    aria-label={`Everyone who got or wanted ${item.name}`}
    className="text-muted-foreground hover:text-gold"
    params={{ itemId: String(item.id) }}
    title="Everyone who got or wanted this"
    to="/items/$itemId"
  >
    <History className="size-4" />
  </Link>
);

/** What the page is about, which its rows don't have to repeat. */
type Subject = "item" | "player";

const AwardRow = ({
  award,
  subject,
}: {
  award: LootAward;
  subject: Subject | undefined;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const { contenderCount } = award;
  const toggle = () => {
    setIsOpen(!isOpen);
  };
  const facts = [
    subject === undefined ? null : formatRaidDate(award.raidDate),
    ...(subject === "item"
      ? []
      : [award.item.type, award.slot === award.item.type ? null : award.slot]),
    award.instance,
  ]
    .filter((part) => part !== null && part !== "")
    .join(", ");
  return (
    <li className="px-3 py-2.5 sm:px-4">
      <div className="grid items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,2fr)_13rem]">
        {subject === "item" ? (
          <span className="flex flex-wrap items-center gap-x-4">
            <CharacterLink character={award.character} />
            <span className="text-muted-foreground text-sm">{facts}</span>
          </span>
        ) : (
          <ItemSlot item={award.item}>
            <span className="text-muted-foreground text-xs">{facts}</span>
          </ItemSlot>
        )}
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1 md:contents",
            subject === "item" ? "pl-7" : "pl-13"
          )}
        >
          {subject === undefined ? (
            <CharacterLink character={award.character} />
          ) : null}
          <span className="flex flex-wrap items-center gap-2 md:col-start-3">
            <ResponseLabel {...award} />
            {award.isExcluded ? (
              <Badge variant="outline">Not counted</Badge>
            ) : null}
          </span>
          <span className="ml-auto flex items-center gap-3">
            {contenderCount > 0 ? (
              <button
                aria-expanded={isOpen}
                className="text-muted-foreground hover:text-gold flex cursor-pointer items-center gap-1 text-sm"
                onClick={toggle}
                type="button"
              >
                {contenderCount} {contenderCount === 1 ? "other" : "others"}{" "}
                wanted this
                {isOpen ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </button>
            ) : (
              <button
                aria-expanded={isOpen}
                aria-label={`Details of ${award.item.name}`}
                className="text-muted-foreground hover:text-gold cursor-pointer"
                onClick={toggle}
                title="Details"
                type="button"
              >
                <Info className="size-4" />
              </button>
            )}
            {subject === "item" ? null : <ItemPageLink item={award.item} />}
          </span>
        </div>
      </div>
      {isOpen ? <AwardDetailsPanel award={award} /> : null}
    </li>
  );
};

/** The same on every page. Dates are only shown outside the loot table. */
export const AwardList = ({
  awards,
  subject,
}: {
  awards: LootAward[];
  subject?: Subject;
}) => (
  <ul className="divide-border/60 divide-y">
    {awards.map((award) => (
      <AwardRow award={award} key={award.id} subject={subject} />
    ))}
  </ul>
);
