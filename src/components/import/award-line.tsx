import { getAwardedAt } from "#/lib/import/award";
import type { Award } from "#/lib/import/award";
import { formatDateTime } from "#/lib/raid-date";

export const AwardLine = ({
  award,
}: {
  award: Pick<Award, "itemName" | "player" | "response" | "sourceId">;
}) => (
  <span className="flex flex-wrap gap-x-2">
    <span className="text-muted-foreground tabular-nums">
      {formatDateTime(getAwardedAt(award.sourceId))}
    </span>
    <span className="font-medium">{award.itemName}</span>
    <span>{award.player}</span>
    <span className="text-muted-foreground">{award.response}</span>
  </span>
);
