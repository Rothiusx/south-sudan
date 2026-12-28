import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import type { SubmitEvent } from "react";
import { useState } from "react";

import { ImportReview } from "#/components/import/import-review";
import {
  describeCounts,
  RecentImports,
} from "#/components/import/recent-imports";
import { RemovedAwards } from "#/components/import/removed-awards";
import { PageHeader } from "#/components/page-header";
import { Button } from "#/components/ui/button";
import { Textarea } from "#/components/ui/textarea";
import { hasRole } from "#/lib/access";
import {
  getRecentImports,
  getRemovedAwards,
} from "#/lib/import/import.functions";
import type { ImportCounts } from "#/lib/import/import.server";
import { loadExport } from "#/lib/import/run-import";

const PasteForm = ({
  error,
  isPending,
  onRead,
}: {
  error: Error | null;
  isPending: boolean;
  onRead: (text: string) => void;
}) => {
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get("export");
    onRead(typeof text === "string" ? text : "");
  };

  return (
    <form className="panel flex flex-col gap-3 p-4" onSubmit={handleSubmit}>
      <label className="font-medium" htmlFor="export">
        RCLootCouncil export
      </label>
      <p className="text-muted-foreground text-sm" id="export-hint">
        In game, type /rc history, choose Player Export (new), then Export, and
        copy everything. JSON works for older raids, but doesn’t say who else
        wanted an item.
      </p>
      <Textarea
        aria-describedby="export-hint"
        className="[field-sizing:fixed] h-48 resize-y font-mono text-xs"
        id="export"
        name="export"
        required
        spellCheck={false}
      />
      {error ? (
        <p className="text-destructive-foreground text-sm" role="alert">
          {error.message}
        </p>
      ) : null}
      <Button className="self-start" disabled={isPending} type="submit">
        {isPending ? "Reading…" : "Read export"}
      </Button>
    </form>
  );
};

const ImportPage = () => {
  const { recentImports, removedAwards } = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const read = useMutation({ mutationFn: loadExport });
  const [finished, setFinished] = useState<ImportCounts>();

  const startOver = () => {
    read.reset();
  };
  const finish = async (counts: ImportCounts) => {
    await router.invalidate({ sync: true });
    setFinished(counts);
    startOver();
  };

  return (
    <>
      <PageHeader title="Import" />
      {finished && !read.data ? (
        <output className="panel border-gold/60 mb-4 block p-3">
          Import finished: {describeCounts(finished)}.
        </output>
      ) : null}
      {read.data ? (
        <ImportReview loaded={read.data} onCancel={startOver} onDone={finish} />
      ) : (
        <PasteForm
          error={read.error}
          isPending={read.isPending}
          onRead={(text) => {
            read.mutate(text);
          }}
        />
      )}
      <RecentImports
        canUndo={hasRole(access.role, "admin")}
        imports={recentImports}
      />
      <RemovedAwards awards={removedAwards} />
    </>
  );
};

export const Route = createFileRoute("/_app/import")({
  beforeLoad: ({ context }) => {
    if (!hasRole(context.access.role, "officer")) {
      redirect({ throw: true, to: "/" });
    }
  },
  component: ImportPage,
  loader: async ({ context }) => {
    const isAdmin = hasRole(context.access.role, "admin");
    const [recentImports, removedAwards] = await Promise.all([
      getRecentImports(),
      isAdmin ? getRemovedAwards() : [],
    ]);
    return { recentImports, removedAwards };
  },
});
