import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { AwardLine } from "#/components/import/award-line";
import { Button } from "#/components/ui/button";
import type { getRemovedAwards } from "#/lib/import/import.functions";
import {
  deleteRemovedAwards,
  restoreRemovedAwards,
} from "#/lib/import/import.functions";

type RemovedAward = Awaited<ReturnType<typeof getRemovedAwards>>[number];

/** Removed awards are kept until an admin deletes them here. */
export const RemovedAwards = ({
  awards,
  canDelete,
}: {
  awards: RemovedAward[];
  canDelete: boolean;
}) => {
  const [isAsking, setIsAsking] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const router = useRouter();
  const selected = awards.filter(({ id }) => ticked.has(id));
  const save = useMutation({
    mutationFn: async (action: typeof deleteRemovedAwards) => {
      await action({ data: selected.map(({ id }) => id) });
      await router.invalidate({ sync: true });
      setIsAsking(false);
      setTicked(new Set());
    },
  });

  if (awards.length === 0) {
    return null;
  }
  return (
    <details className="panel mt-10 p-4">
      <summary className="font-display cursor-pointer text-lg">
        Removed awards ({awards.length})
      </summary>
      <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
        These don’t show up anywhere, but are kept so you can restore them.
        {canDelete
          ? " Deleting them can’t be undone. If they’re still in an export, importing it adds them again."
          : null}
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          checked={selected.length === awards.length}
          onChange={(event) => {
            setTicked(
              new Set(event.target.checked ? awards.map(({ id }) => id) : [])
            );
          }}
          type="checkbox"
        />
        Select all
      </label>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm">
        {awards.map((award) => (
          <li key={award.id}>
            <label className="flex items-start gap-2">
              <input
                checked={ticked.has(award.id)}
                className="mt-1"
                onChange={(event) => {
                  const changed = new Set(ticked);
                  if (event.target.checked) {
                    changed.add(award.id);
                  } else {
                    changed.delete(award.id);
                  }
                  setTicked(changed);
                }}
                type="checkbox"
              />
              <AwardLine award={award} />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {isAsking ? (
          <>
            Delete {selected.length} for good?
            <Button
              disabled={save.isPending || selected.length === 0}
              onClick={() => {
                save.mutate(deleteRemovedAwards);
              }}
              size="sm"
              variant="destructive"
            >
              Delete
            </Button>
            <Button
              onClick={() => {
                setIsAsking(false);
              }}
              size="sm"
              variant="outline"
            >
              Keep
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={save.isPending || selected.length === 0}
              onClick={() => {
                save.mutate(restoreRemovedAwards);
              }}
              size="sm"
              variant="outline"
            >
              Restore
            </Button>
            {canDelete ? (
              <Button
                disabled={save.isPending || selected.length === 0}
                onClick={() => {
                  setIsAsking(true);
                }}
                size="sm"
                variant="outline"
              >
                Delete permanently…
              </Button>
            ) : null}
          </>
        )}
      </div>
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
    </details>
  );
};
