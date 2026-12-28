import { ResponseLabel } from "#/components/loot/response-label";
import type { LootAward } from "#/lib/loot/loot.server";
import { countBy } from "#/lib/loot/totals";

/** "BiS 3, OS 1" for what counts as loot. */
export const ResponseCounts = ({ awards }: { awards: LootAward[] }) => {
  const counted = awards.filter(({ countsAsLoot }) => countsAsLoot);
  const counts = countBy(counted, ({ response }) => response);
  const labels = new Map(
    counted
      .toSorted((a, b) => (a.value?.order ?? 0) - (b.value?.order ?? 0))
      .map((award) => [award.response, award])
  );
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {[...labels].map(([response, award]) => (
        <li className="flex items-center gap-1.5 text-sm" key={response}>
          <ResponseLabel {...award} />
          <span className="font-medium tabular-nums">
            {counts.get(response)}
          </span>
        </li>
      ))}
    </ul>
  );
};
