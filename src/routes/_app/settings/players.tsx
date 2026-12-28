import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { ClassIcon } from "#/components/class-icon";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { NativeSelect } from "#/components/ui/native-select";
import { getClassColor } from "#/lib/player-class";
import {
  addAlt,
  chooseMain,
  getPlayers,
  removeAlt,
} from "#/lib/players/players.functions";
import type { PlayerSummary } from "#/lib/players/players.server";
import { isSimilarName } from "#/lib/players/similar-name";

const CharacterOptions = ({
  players,
  title,
}: {
  players: PlayerSummary[];
  title: string;
}) =>
  players.length === 0 ? null : (
    <optgroup label={title}>
      {players
        .flatMap(({ characters }) => characters)
        .map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
    </optgroup>
  );

const PlayersPage = () => {
  const players = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const change = useMutation({
    mutationFn: async (save: () => Promise<void>) => {
      await save();
      await router.invalidate({ sync: true });
    },
  });

  return (
    <>
      <p className="text-muted-foreground max-w-2xl text-sm">
        Link the characters that belong to one person. The player gets the name
        of the main. This only changes how loot is grouped, and unlinking puts
        it back.
      </p>
      {change.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {change.error.message}
        </p>
      ) : null}
      {players.length === 0 ? (
        <p className="mt-4">No loot imported yet.</p>
      ) : null}
      <fieldset
        className="mt-3 min-w-0"
        disabled={access.readOnly || change.isPending}
      >
        <ul className="panel divide-border/60 divide-y text-sm empty:hidden">
          {players.map((player) => {
            const others = players.filter(({ id }) => id !== player.id);
            const isSimilar = ({ characters }: PlayerSummary) =>
              characters.some(({ name }) =>
                player.characters.some((own) => isSimilarName(own.name, name))
              );
            const similar = others.filter(isSimilar);
            return (
              <li
                className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3"
                key={player.id}
              >
                <ul className="flex flex-1 flex-col gap-2">
                  {player.characters.map(
                    ({ id, isMain, name, playerClass }) => (
                      <li
                        className="flex flex-wrap items-center gap-2"
                        key={id}
                      >
                        <ClassIcon
                          className={isMain ? undefined : "ml-4"}
                          playerClass={playerClass}
                        />
                        <span
                          className={isMain ? "font-medium" : undefined}
                          style={{ color: getClassColor(playerClass) }}
                        >
                          {name}
                        </span>
                        {player.characters.length > 1 && isMain ? (
                          <Badge variant="secondary">Main</Badge>
                        ) : null}
                        {isMain ? null : (
                          <Button
                            aria-label={`Make ${name} the main`}
                            onClick={() => {
                              change.mutate(async () => {
                                await chooseMain({ data: id });
                              });
                            }}
                            size="xs"
                            type="button"
                            variant="outline"
                          >
                            Make main
                          </Button>
                        )}
                        {player.characters.length > 1 ? (
                          <Button
                            aria-label={`Unlink ${name}`}
                            onClick={() => {
                              change.mutate(async () => {
                                await removeAlt({ data: id });
                              });
                            }}
                            size="xs"
                            type="button"
                            variant="outline"
                          >
                            Unlink
                          </Button>
                        ) : null}
                      </li>
                    )
                  )}
                </ul>
                <NativeSelect
                  aria-label={`Link a character to ${player.name}`}
                  className="h-8"
                  onChange={(event) => {
                    const characterId = Number(event.target.value);
                    change.mutate(async () => {
                      await addAlt({
                        data: { characterId, playerId: player.id },
                      });
                    });
                  }}
                  value=""
                >
                  <option disabled value="">
                    {similar.length > 0
                      ? "Link a character… (similar name found)"
                      : "Link a character…"}
                  </option>
                  <CharacterOptions players={similar} title="Similar name" />
                  <CharacterOptions
                    players={others.filter((other) => !similar.includes(other))}
                    title="Everyone else"
                  />
                </NativeSelect>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </>
  );
};

export const Route = createFileRoute("/_app/settings/players")({
  component: PlayersPage,
  loader: async () => await getPlayers(),
});
