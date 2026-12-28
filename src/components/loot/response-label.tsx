import { Badge } from "#/components/ui/badge";
import type { LootAward } from "#/lib/loot/loot.server";

type Response = Pick<LootAward, "response" | "status" | "value">;

export const ResponseLabel = ({ response, status, value }: Response) => (
  <span className="inline-flex items-center gap-1.5 text-sm">
    {value ? (
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: value.color }}
      />
    ) : null}
    {response}
    {status === "unknown" ? <Badge variant="outline">Unknown</Badge> : null}
    {status === "no-request" ? <Badge variant="outline">Review</Badge> : null}
  </span>
);
