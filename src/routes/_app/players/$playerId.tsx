import { createFileRoute } from "@tanstack/react-router";

import { AwardList } from "#/components/loot/award-list";
import { MissedList } from "#/components/loot/missed-list";
import { ResponseCounts } from "#/components/loot/response-counts";
import { getPlayer } from "#/lib/loot/loot.functions";
import { orNotFound } from "#/lib/or-not-found";
import { getClassColor } from "#/lib/player-class";

const PlayerPage = () => {
  const player = Route.useLoaderData();
  return (
    <>
      <h1 className="text-xl font-semibold">{player.name}</h1>
      {player.characters.map(({ awards, id, missed, name, playerClass }) => (
        <section className="mt-6" key={id}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b pb-2">
            <h2
              className="font-semibold"
              style={{ color: getClassColor(playerClass) }}
            >
              {name}
            </h2>
            <ResponseCounts awards={awards} />
          </div>
          {awards.length === 0 ? (
            <p className="mt-2 text-sm">No loot yet.</p>
          ) : (
            <AwardList awards={awards} showDate />
          )}
          <h3 className="mt-6 font-medium">Wanted but didn’t get</h3>
          <MissedList missed={missed} show="item" />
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
