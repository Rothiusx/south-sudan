import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import {
  ChecklistEditor,
  describeAttendance,
} from "#/components/attendance/checklist-editor";
import { Button } from "#/components/ui/button";
import {
  getChecklist,
  updateChecklist,
} from "#/lib/attendance/attendance.functions";
import { orNotFound } from "#/lib/or-not-found";
import { formatRaidDate } from "#/lib/raid-date";

const ChecklistPage = () => {
  const { checklist, entries: saved, raidDate } = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const isRecorded = saved.length > 0;
  const [entries, setEntries] = useState(
    isRecorded
      ? saved
      : checklist.appeared.map(({ name }) => ({
          name,
          status: "present" as const,
        }))
  );
  const save = useMutation({
    mutationFn: async () => {
      await updateChecklist({ data: { entries, raidDate } });
      await router.invalidate({ sync: true });
    },
  });

  return (
    <>
      <Link
        className="text-muted-foreground text-sm underline underline-offset-4"
        to="/settings/attendance"
      >
        All dates
      </Link>
      <h2 className="mt-2 text-lg font-semibold">{formatRaidDate(raidDate)}</h2>
      <p className="mb-3 text-sm">
        {isRecorded ? "Saved" : "Not recorded yet"}. Ticked:{" "}
        {describeAttendance(entries)}.
      </p>
      <fieldset
        className="min-w-0"
        disabled={access.readOnly || save.isPending}
      >
        <ChecklistEditor
          checklist={checklist}
          entries={entries}
          onChange={(changed) => {
            save.reset();
            setEntries(changed);
          }}
        />
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <Button
            onClick={() => {
              save.mutate();
            }}
            type="button"
          >
            {save.isPending ? "Saving…" : "Save attendance"}
          </Button>
          {save.isSuccess ? <output>Saved.</output> : null}
          {entries.length === 0 ? (
            <span>With nobody ticked, this date counts as not recorded.</span>
          ) : null}
        </div>
      </fieldset>
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/settings/attendance/$raidDate")({
  component: ChecklistPage,
  loader: async ({ params }) => {
    const { data } = z.iso.date().safeParse(params.raidDate);
    return orNotFound(data === undefined ? null : await getChecklist({ data }));
  },
});
