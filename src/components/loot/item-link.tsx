import { useEffect } from "react";

import type { ItemReference } from "#/lib/item-reference";
import { refreshTooltips } from "#/lib/wowhead";

const WowheadLink = ({ id, name }: { id: number; name: string }) => {
  useEffect(() => {
    refreshTooltips();
  }, []);

  return (
    <a
      className="font-medium underline-offset-4 hover:underline"
      href={`https://www.wowhead.com/forever/item=${id}`}
      rel="noreferrer"
      target="_blank"
    >
      {name}
    </a>
  );
};

/** An item's name, with Wowhead's icon and tooltip when its ID is known. */
export const ItemLink = ({ item }: { item: ItemReference }) =>
  item.id === null ? (
    <span className="font-medium">{item.name}</span>
  ) : (
    // Wowhead changes the link itself, so another item needs a new one.
    <WowheadLink id={item.id} key={item.id} name={item.name} />
  );
