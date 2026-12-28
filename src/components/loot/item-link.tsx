import { cn } from "cn";
import type { ReactNode } from "react";
import { useEffect } from "react";

import type { ItemReference } from "#/lib/item-reference";
import { refreshTooltips } from "#/lib/wowhead";

const WowheadLink = ({
  id,
  isLarge,
  name,
}: {
  id: number;
  isLarge: boolean;
  name: string;
}) => {
  useEffect(() => {
    refreshTooltips();
  }, []);

  return (
    <a
      className="font-medium underline-offset-4 hover:underline"
      data-wh-icon-size={isLarge ? "large" : undefined}
      href={`https://www.wowhead.com/forever/item=${id}`}
      rel="noreferrer"
      target="_blank"
    >
      {name}
    </a>
  );
};

/** An item's name, with Wowhead's icon and tooltip when its ID is known. */
export const ItemLink = ({
  isLarge = false,
  item,
}: {
  /** Only inside an `ItemSlot`, which gives the icon its place and size. */
  isLarge?: boolean;
  item: ItemReference;
}) =>
  item.id === null ? (
    <span className="font-medium">{item.name}</span>
  ) : (
    // Wowhead changes the link itself, so another item needs a new one.
    <WowheadLink
      id={item.id}
      isLarge={isLarge}
      key={item.id}
      name={item.name}
    />
  );

/** An item with a big icon, and its details below the name. */
export const ItemSlot = ({
  children,
  className,
  item,
}: {
  children?: ReactNode;
  className?: string;
  item: ItemReference;
}) => (
  <div
    className={cn(
      "item-slot flex min-h-(--slot) flex-col justify-center pl-[calc(var(--slot)+0.75rem)] [--slot:2.5rem]",
      className
    )}
  >
    <span>
      <ItemLink isLarge item={item} />
    </span>
    {children}
  </div>
);
