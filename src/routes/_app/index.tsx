import { createFileRoute, Link } from "@tanstack/react-router";

import { RaidHaul } from "#/components/loot/raid-haul";
import { ResponseCounts } from "#/components/loot/response-counts";
import { TotalsTable } from "#/components/loot/totals-table";
import { PageHeader } from "#/components/page-header";
import { hasRole } from "#/lib/access";
import { getLoot } from "#/lib/loot/loot.functions";
import { getUncounted } from "#/lib/loot/totals";
import { formatRaidDate } from "#/lib/raid-date";
import { getScene, rankInstances } from "#/lib/raid-scene";

const showHidden = { showHidden: true } as const;

const OverviewPage = () => {
  const loot = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const counted = loot.awards.filter(({ countsAsLoot }) => countsAsLoot);
  const uncounted = [...getUncounted(loot)].map(
    ([response, count]) => `${count} ${response}`
  );
  const lastDate = counted[0]?.raidDate;
  const latest = counted.filter(({ raidDate }) => raidDate === lastDate);
  const highlights = latest.filter(({ value }) => value?.isHighlight === true);
  const instances = rankInstances(latest);
  const raidCount = new Set(latest.map(({ raidId }) => raidId)).size;

  if (loot.awards.length === 0) {
    return (
      <PageHeader title="Overview">
        <p>No loot imported yet.</p>
      </PageHeader>
    );
  }
  return (
    <>
      <PageHeader
        scene={getScene(instances[0])}
        title={instances.length > 0 ? instances.join(" and ") : "Overview"}
        variant="tall"
      >
        {lastDate === undefined ? null : (
          <p>
            {raidCount === 1 ? "Our last raid" : `Our last ${raidCount} raids`},{" "}
            {formatRaidDate(lastDate)}
          </p>
        )}
      </PageHeader>
      {highlights.length > 0 ? (
        <section className="panel p-4 backdrop-blur-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <h2 className="text-lg">Who got what</h2>
            <ResponseCounts awards={highlights} />
          </div>
          <RaidHaul awards={highlights} />
        </section>
      ) : null}
      <section className="mt-10">
        <h2 className="text-2xl">Loot so far</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {counted.length} items counted.
          {uncounted.length > 0
            ? ` Not counted: ${uncounted.join(", ")}.`
            : null}{" "}
          {hasRole(access.role, "officer") && uncounted.length > 0 ? (
            <Link
              className="text-foreground hover:text-gold underline underline-offset-4"
              search={showHidden}
              to="/loot"
            >
              Show them in the loot table
            </Link>
          ) : null}
        </p>
        <TotalsTable loot={loot} />
      </section>
    </>
  );
};

export const Route = createFileRoute("/_app/")({
  component: OverviewPage,
  loader: async () => await getLoot(),
});
