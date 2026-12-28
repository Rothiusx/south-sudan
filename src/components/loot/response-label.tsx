import { Badge } from "#/components/ui/badge";
import type { LootAward } from "#/lib/loot/loot.server";

type Response = Pick<LootAward, "response" | "status" | "value">;

export const ResponseLabel = ({ response, status, value }: Response) => (
  <span className="inline-flex items-center gap-1.5 text-sm">
    {value ? (
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full shadow-[0_0_6px_currentColor]"
        style={{ backgroundColor: value.color, color: value.color }}
      />
    ) : null}
    {response}
    {status === "unknown" ? <Badge variant="outline">Unknown</Badge> : null}
    {status === "no-request" ? <Badge variant="outline">Review</Badge> : null}
  </span>
);
