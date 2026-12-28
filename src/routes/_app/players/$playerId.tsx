import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";

import { ClassIcon } from "#/components/class-icon";
import { AwardList } from "#/components/loot/award-list";
import { MissedList } from "#/components/loot/missed-list";
import { ResponseCounts } from "#/components/loot/response-counts";
import { PageHeader } from "#/components/page-header";
import { getPlayer } from "#/lib/loot/loot.functions";
import { orNotFound } from "#/lib/or-not-found";
import { getClassColor } from "#/lib/player-class";
import { formatRaidDate } from "#/lib/raid-date";

const statusNames = {
  absent: "Not there",
  bench: "Bench",
  "not-recorded": "Not recorded",
  present: "Present",
};

const statusColors = {
  absent: "bg-transparent",
  bench: "bg-gold/50",
  "not-recorded": "border-dashed bg-transparent",
  present: "bg-gold",
};

const PlayerPage = () => {
  const player = Route.useLoaderData();
  // The main comes first, and the player has its name.
  const playerClass = player.characters[0]?.playerClass ?? null;
  const attended = player.raids.filter(
    ({ status }) => status === "present" || status === "bench"
  );
  return (
    <>
      <PageHeader
        title={
          <span
            className="flex items-center gap-3"
            style={{ color: getClassColor(playerClass) }}
          >
            <ClassIcon className="size-10" playerClass={playerClass} />
            {player.name}
          </span>
        }
      />
      <details className="panel px-4 py-3 text-sm">
        <summary className="cursor-pointer">
          {player.raids.every(({ status }) => status === "not-recorded")
            ? "Attendance not recorded"
            : `Raids attended: ${attended.length}`}
          <span aria-hidden className="ml-3 inline-flex flex-wrap gap-1">
            {player.raids.toReversed().map(({ raidDate, status }) => (
              <span
                className={cn(
                  "border-gold/60 size-3 rounded-[2px] border",
                  statusColors[status]
                )}
                key={raidDate}
              />
            ))}
          </span>
        </summary>
        <ul className="mt-2 flex flex-col gap-1 border-l-2 pl-3">
          {player.raids.map(({ raidDate, status }) => (
            <li key={raidDate}>
              {formatRaidDate(raidDate)}{" "}
              <span className="text-muted-foreground">
                {statusNames[status]}
              </span>
            </li>
          ))}
        </ul>
      </details>
      {player.characters.map(({ awards, id, missed, name, ...character }) => (
        <section className="panel mt-6" key={id}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-4 py-3">
            {player.characters.length === 1 ? (
              <h2 className="text-xl">Loot</h2>
            ) : (
              <h2
                className="flex items-center gap-2.5 text-xl"
                style={{ color: getClassColor(character.playerClass) }}
              >
                <ClassIcon
                  className="size-8"
                  playerClass={character.playerClass}
                />
                {name}
              </h2>
            )}
            <ResponseCounts awards={awards} />
          </div>
          {awards.length === 0 ? (
            <p className="p-4 text-sm">No loot yet.</p>
          ) : (
            <AwardList awards={awards} subject="player" />
          )}
          <div className="border-t p-4">
            <h3 className="font-medium">Wanted but didn’t get</h3>
            <MissedList missed={missed} show="item" />
          </div>
        </section>
      ))}
    </>
  );
};

export const Route = createFileRoute("/_app/players/$playerId")({
  component: PlayerPage,
  loader: async ({ params }) => {
    const id = Number(params.playerId);
    const player = Number.isSafeInteger(id)
      ? await getPlayer({ data: id })
      : null;
    return orNotFound(player);
  },
});
