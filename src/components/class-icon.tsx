import { cn } from "cn";

import { formatClass, getClassColor } from "#/lib/player-class";

/** The class crest from Wowhead, on the class colour when it's blocked. */
export const ClassIcon = ({
  className,
  playerClass,
}: {
  className?: string;
  playerClass: string | null;
}) =>
  playerClass === null ? null : (
    <img
      alt={formatClass(playerClass)}
      className={cn(
        "size-6 shrink-0 rounded-sm border border-black/60 text-[0]",
        className
      )}
      height={36}
      src={`https://wow.zamimg.com/images/wow/icons/medium/classicon_${playerClass.toLowerCase()}.jpg`}
      style={{ backgroundColor: getClassColor(playerClass) }}
      width={36}
    />
  );
