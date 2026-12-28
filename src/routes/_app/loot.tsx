import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { AwardList } from "#/components/loot/award-list";
import { LootFilters } from "#/components/loot/loot-filters";
import { ResponseCounts } from "#/components/loot/response-counts";
import { PageHeader } from "#/components/page-header";
import { Button } from "#/components/ui/button";
import { hasRole } from "#/lib/access";
import type { LootSearch } from "#/lib/loot/filter";
import {
  filterAwards,
  lootSearchSchema,
  toDiscordText,
} from "#/lib/loot/filter";
import { getLoot } from "#/lib/loot/loot.functions";
import type { Character, LootAward, Raid } from "#/lib/loot/loot.server";
import { formatRaidDate } from "#/lib/raid-date";
import { getScene, rankInstances } from "#/lib/raid-scene";

/** Every date adds dozens of icons to load, so older ones wait. */
const datesPerPage = 4;

/** Counts players, so a main and an alt are one. */
const describeRaid = (raid: Raid | undefined, characters: Character[]) => {
  if (!raid || raid.attended.length === 0) {
    return "Attendance not recorded";
  }
  const ids = new Set(raid.attended.map(({ characterId }) => characterId));
  const attended = new Set(
    characters.filter(({ id }) => ids.has(id)).map(({ playerId }) => playerId)
  );
  return `${attended.size} players attended`;
};

/** The pictures of a night's raids, side by side. */
const RaidBanner = ({ instances }: { instances: string[] }) => (
  <div aria-hidden className="absolute inset-0 -z-10 flex overflow-hidden">
    {[...new Set(instances.map(getScene))].map((scene) => (
      <div
        className="border-gold/50 -ml-12 flex-1 -skew-x-12 overflow-hidden border-l-2 first:border-l-0 last:-mr-12"
        key={scene}
      >
        <div
          className="-mx-12 h-full skew-x-12 bg-cover bg-[70%_62%]"
          style={{ backgroundImage: `url(${scene})` }}
        />
      </div>
    ))}
    <div className="from-background/95 to-background/10 absolute inset-0 bg-linear-to-t" />
  </div>
);

const DateSection = ({
  attendance,
  awards,
  canEdit,
  raidDate,
}: {
  attendance: string;
  awards: LootAward[];
  canEdit: boolean;
  raidDate: string;
}) => {
  const copy = useMutation({
    mutationFn: async () => {
      await navigator.clipboard.writeText(toDiscordText(raidDate, awards));
    },
  });
  const instances = rankInstances(awards);
  return (
    <section className="panel mt-8 overflow-hidden">
      <div className="relative isolate flex flex-wrap items-end gap-x-6 gap-y-2 border-b px-4 pt-14 pb-3">
        <RaidBanner instances={instances} />
        <div className="w-full sm:w-auto">
          <h2 className="text-2xl text-white">{formatRaidDate(raidDate)}</h2>
          <p className="text-sm">{instances.join(" and ")}</p>
        </div>
        <ResponseCounts awards={awards} />
        {canEdit ? (
          <Link
            className="hover:text-gold text-sm underline underline-offset-4"
            params={{ raidDate }}
            to="/settings/attendance/$raidDate"
          >
            {attendance}
          </Link>
        ) : (
          <span className="text-sm">{attendance}</span>
        )}
        <Button
          className="ml-auto"
          onClick={() => {
            copy.mutate();
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {copy.isSuccess ? "Copied" : "Copy for Discord"}
        </Button>
      </div>
      {copy.isError ? (
        <p
          className="text-destructive-foreground px-4 pt-3 text-sm"
          role="alert"
        >
          Your browser didn’t allow copying.
        </p>
      ) : null}
      <AwardList awards={awards} />
    </section>
  );
};

const LootPage = () => {
  const loot = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { access } = Route.useRouteContext();
  const [dateCount, setDateCount] = useState(datesPerPage);

  const isOfficer = hasRole(access.role, "officer");
  const awards = filterAwards(loot.awards, search);
  const dates = [...Map.groupBy(awards, ({ raidDate }) => raidDate)];

  const setSearch = async (changes: LootSearch) => {
    await navigate({
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, ...changes }),
    });
  };

  return (
    <>
      <PageHeader title="Loot" />
      <LootFilters
        canShowHidden={isOfficer}
        loot={loot}
        onChange={(changes) => {
          void setSearch(changes);
        }}
        onClear={() => {
          void navigate({ replace: true, resetScroll: false, search: {} });
        }}
        search={search}
      />
      {dates.length === 0 ? (
        <p className="text-muted-foreground mt-8">
          {loot.awards.length === 0
            ? "No loot imported yet."
            : "Nothing matches these filters."}
        </p>
      ) : null}
      {dates.slice(0, dateCount).map(([raidDate, received]) => (
        <DateSection
          attendance={describeRaid(
            loot.raids.find((raid) => raid.raidDate === raidDate),
            loot.characters
          )}
          awards={received}
          canEdit={isOfficer}
          key={raidDate}
          raidDate={raidDate}
        />
      ))}
      {dates.length > dateCount ? (
        <Button
          className="mt-6"
          onClick={() => {
            setDateCount((count) => count + datesPerPage);
          }}
          type="button"
          variant="outline"
        >
          Show older dates
        </Button>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/loot")({
  component: LootPage,
  loader: async () => await getLoot(),
  // Filters change the URL, but not what has to be loaded.
  staleTime: 60_000,
  validateSearch: lootSearchSchema,
});
