import { useMutation } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "#/components/ui/button";
import { removeAward } from "#/lib/import/import.functions";

const appRoute = getRouteApi("/_app");

/** For awards that were a mistake, such as one the addon made twice. */
export const RemoveAward = ({ awardId }: { awardId: number }) => {
  const [isAsking, setIsAsking] = useState(false);
  const router = useRouter();
  const { access } = appRoute.useRouteContext();
  const remove = useMutation({
    mutationFn: async () => {
      await removeAward({ data: awardId });
      await router.invalidate({ sync: true });
    },
  });

  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3">
      {isAsking ? (
        <>
          <span>
            Remove this award? It stays removed when you import again. You can
            restore it on the Import page.
          </span>
          <Button
            disabled={access.readOnly || remove.isPending}
            onClick={() => {
              remove.mutate();
            }}
            size="sm"
            variant="destructive"
          >
            {remove.isPending ? "Removing…" : "Remove"}
          </Button>
          <Button
            disabled={remove.isPending}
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
            disabled={access.readOnly}
            onClick={() => {
              setIsAsking(true);
            }}
            size="sm"
            variant="outline"
          >
            Remove award…
          </Button>
          <span className="text-muted-foreground">
            For an item that was awarded twice, or went to someone else.
          </span>
        </>
      )}
      {remove.isError ? (
        <p className="text-destructive-foreground w-full" role="alert">
          Not removed. {remove.error.message}
        </p>
      ) : null}
    </div>
  );
};
