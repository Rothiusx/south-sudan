import { useMutation } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";

import { Button } from "#/components/ui/button";
import { mergeRaids, undoMerge } from "#/lib/attendance/attendance.functions";
import { formatGroup } from "#/lib/raid";

interface Group {
  id: number;
  lootedBy: string;
}

/**
 * A raid is split when someone else starts handing out the loot. That's wrong
 * when only the loot master changed, so this puts it back together.
 */
export const RaidGroups = ({
  groups,
  merged,
  raidId,
}: {
  /** Other raids in the same instance that night. */
  groups: Group[];
  /** What was already merged into this raid. */
  merged: Group[];
  raidId: number;
}) => {
  const router = useRouter();
  const navigate = useNavigate();
  const merge = useMutation({
    mutationFn: async (intoId: number) => {
      await mergeRaids({ data: { intoId, raidId } });
      await navigate({
        params: { raidId: String(intoId) },
        to: "/settings/attendance/$raidId",
      });
      await router.invalidate({ sync: true });
    },
  });
  const split = useMutation({
    mutationFn: async (data: number) => {
      await undoMerge({ data });
      await router.invalidate({ sync: true });
    },
  });
  const error = merge.error ?? split.error;
  const isPending = merge.isPending || split.isPending;

  if (groups.length + merged.length === 0) {
    return null;
  }
  return (
    <section className="panel mt-4 flex flex-col gap-3 p-4 text-sm">
      <h3 className="font-medium">Same raid?</h3>
      <p className="text-muted-foreground max-w-2xl">
        Loot handed out by someone else counts as another group’s raid. If only
        the loot master changed, merge them. Their attendance is combined.
      </p>
      <ul className="flex flex-col gap-2">
        {groups.map(({ id, lootedBy }) => (
          <li key={id}>
            <Button
              disabled={isPending}
              onClick={() => {
                merge.mutate(id);
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Merge into {formatGroup(lootedBy)}
            </Button>
          </li>
        ))}
        {merged.map(({ id, lootedBy }) => (
          <li className="flex flex-wrap items-center gap-3" key={id}>
            Includes {formatGroup(lootedBy)}
            <Button
              disabled={isPending}
              onClick={() => {
                split.mutate(id);
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Split again
            </Button>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="text-destructive-foreground" role="alert">
          Not saved. {error.message}
        </p>
      ) : null}
    </section>
  );
};
