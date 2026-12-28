import { ItemPageLink } from "#/components/loot/award-list";
import { CharacterLink } from "#/components/loot/character-link";
import { ItemLink } from "#/components/loot/item-link";
import { ResponseLabel } from "#/components/loot/response-label";
import type { MissedItem } from "#/lib/loot/loot.server";
import { formatRaidDate } from "#/lib/raid-date";

/** Wanted but never received, for one character or one item. */
export const MissedList = ({
  missed,
  show,
}: {
  missed: MissedItem[];
  show: "character" | "item";
}) => (
  <>
    <p className="text-muted-foreground text-sm">
      Only covers raids where the export says who else wanted an item.
    </p>
    {missed.length === 0 ? (
      <p className="mt-2 text-sm">Nothing recorded.</p>
    ) : (
      <ul className="mt-1 divide-y">
        {missed.map(({ character, item, raidDate, times, ...response }) => (
          <li
            className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2"
            key={`${character.id} ${item.id}`}
          >
            {show === "item" ? (
              <span className="flex items-center gap-2">
                <ItemLink item={item} />
                <ItemPageLink item={item} />
              </span>
            ) : (
              <CharacterLink character={character} />
            )}
            <ResponseLabel
              {...response}
              status={response.value ? "value" : "unknown"}
            />
            <span className="text-muted-foreground text-sm">
              {formatRaidDate(raidDate)}
              {times > 1 ? `, asked ${times} times` : null}
            </span>
          </li>
        ))}
      </ul>
    )}
  </>
);
