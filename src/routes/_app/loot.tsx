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
import { getScene } from "#/lib/raid-scene";

/** Every date adds dozens of icons to load, so older ones wait. */
const datesPerPage = 4;

/** Counts players, so a main and an alt are one. */
const describeAttendance = (raid: Raid, characters: Character[]) => {
  if (raid.attended.length === 0) {
    return "Attendance not recorded";
  }
  const ids = new Set(raid.attended.map(({ characterId }) => characterId));
  const attended = new Set(
    characters.filter(({ id }) => ids.has(id)).map(({ playerId }) => playerId)
  );
  return `${attended.size} players attended`;
};

const RaidSection = ({
  attendance,
  awards,
  canEdit,
  raid,
}: {
  attendance: string;
  awards: LootAward[];
  canEdit: boolean;
  raid: Raid;
}) => {
  const copy = useMutation({
    mutationFn: async () => {
      await navigator.clipboard.writeText(toDiscordText(raid, awards));
    },
  });
  return (
    <section className="panel mt-3 overflow-hidden">
      <div className="relative isolate flex flex-wrap items-end gap-x-6 gap-y-2 border-b px-4 pt-14 pb-3">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-cover bg-[70%_62%]"
          style={{ backgroundImage: `url(${getScene(raid.instance)})` }}
        >
          <div className="from-background/95 to-background/10 absolute inset-0 bg-linear-to-t" />
        </div>
        <h3 className="font-display w-full text-xl text-white sm:w-auto">
          {raid.name}
        </h3>
        <ResponseCounts awards={awards} />
        {canEdit ? (
          <Link
            className="hover:text-gold text-sm underline underline-offset-4"
            params={{ raidId: String(raid.id) }}
            to="/settings/attendance/$raidId"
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
  const byRaid = Map.groupBy(awards, ({ raidId }) => raidId);
  const nights = [
    ...Map.groupBy(
      loot.raids.filter(({ id }) => byRaid.has(id)),
      ({ raidDate }) => raidDate
    ),
  ];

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
      {nights.length === 0 ? (
        <p className="text-muted-foreground mt-8">
          {loot.awards.length === 0
            ? "No loot imported yet."
            : "Nothing matches these filters."}
        </p>
      ) : null}
      {nights.slice(0, dateCount).map(([raidDate, raids]) => (
        <section className="mt-8" key={raidDate}>
          <h2 className="text-2xl text-white">{formatRaidDate(raidDate)}</h2>
          {raids.map((raid) => (
            <RaidSection
              attendance={describeAttendance(raid, loot.characters)}
              awards={byRaid.get(raid.id) ?? []}
              canEdit={isOfficer}
              key={raid.id}
              raid={raid}
            />
          ))}
        </section>
      ))}
      {nights.length > dateCount ? (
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
