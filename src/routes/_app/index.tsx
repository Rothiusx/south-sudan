import { createFileRoute } from "@tanstack/react-router";

import { getLoot } from "#/lib/loot/loot.functions";
import { getCharacterTotals, getUncounted } from "#/lib/loot/totals";

const OverviewPage = () => {
  const loot = Route.useLoaderData();
  const totals = getCharacterTotals(loot);
  const columns = loot.values.filter(({ countsAsLoot }) => countsAsLoot);
  const uncounted = [...getUncounted(loot)].map(
    ([response, count]) => `${count} ${response}`
  );

  return (
    <>
      <h1 className="text-xl font-semibold">Overview</h1>
      {loot.awards.length === 0 ? (
        <p className="text-muted-foreground mt-2">No loot imported yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-4 font-medium" scope="col">
                  Character
                </th>
                {columns.map(({ color, name }) => (
                  <th
                    className="px-2 py-2 text-right font-medium"
                    key={name}
                    scope="col"
                  >
                    <span
                      aria-hidden
                      className="mr-1.5 inline-block size-2 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {name}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-medium" scope="col">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {totals.map(({ character, characterId, counts, total }) => (
                <tr className="border-b" key={characterId}>
                  <th className="py-2 pr-4 text-left font-normal" scope="row">
                    {character}
                  </th>
                  {columns.map(({ name }) => (
                    <td className="px-2 py-2 text-right" key={name}>
                      {counts.get(name) ?? (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                  ))}
                  <td className="py-2 pl-2 text-right font-medium">{total}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th className="py-2 pr-4 text-left font-medium" scope="row">
                  All
                </th>
                {columns.map(({ name }) => (
                  <td className="px-2 py-2 text-right font-medium" key={name}>
                    {totals.reduce(
                      (sum, { counts }) => sum + (counts.get(name) ?? 0),
                      0
                    )}
                  </td>
                ))}
                <td className="py-2 pl-2 text-right font-medium">
                  {totals.reduce((sum, { total }) => sum + total, 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {uncounted.length > 0 ? (
        <p className="text-muted-foreground mt-4 text-sm">
          Not counted: {uncounted.join(", ")}.
        </p>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/")({
  component: OverviewPage,
  loader: async () => await getLoot(),
});
