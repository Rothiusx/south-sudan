import { createFileRoute, Link } from "@tanstack/react-router";

import { TotalsTable } from "#/components/loot/totals-table";
import { hasRole } from "#/lib/access";
import { getLoot } from "#/lib/loot/loot.functions";
import { getUncounted } from "#/lib/loot/totals";

const showHidden = { showHidden: true } as const;

const OverviewPage = () => {
  const loot = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const counted = loot.awards.filter(({ countsAsLoot }) => countsAsLoot);
  const uncounted = [...getUncounted(loot)].map(
    ([response, count]) => `${count} ${response}`
  );

  return (
    <>
      <h1 className="text-xl font-semibold">Overview</h1>
      {loot.awards.length === 0 ? (
        <p className="text-muted-foreground mt-2">No loot imported yet.</p>
      ) : (
        <>
          <p className="text-muted-foreground mt-1 text-sm">
            {counted.length} items counted.
            {uncounted.length > 0
              ? ` Not counted: ${uncounted.join(", ")}.`
              : null}{" "}
            {hasRole(access.role, "officer") && uncounted.length > 0 ? (
              <Link
                className="text-foreground underline underline-offset-4"
                search={showHidden}
                to="/loot"
              >
                Show them in the loot table
              </Link>
            ) : null}
          </p>
          <TotalsTable loot={loot} />
        </>
      )}
    </>
  );
};

export const Route = createFileRoute("/_app/")({
  component: OverviewPage,
  loader: async () => await getLoot(),
});
