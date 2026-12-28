import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import {
  ChecklistEditor,
  describeAttendance,
} from "#/components/attendance/checklist-editor";
import { RaidGroups } from "#/components/attendance/raid-groups";
import { Button } from "#/components/ui/button";
import {
  getChecklist,
  updateChecklist,
} from "#/lib/attendance/attendance.functions";
import { addClasses } from "#/lib/attendance/checklist";
import { toNameKey } from "#/lib/name-key";
import { orNotFound } from "#/lib/or-not-found";
import { formatGroup } from "#/lib/raid";
import { formatRaidDate } from "#/lib/raid-date";

const ChecklistPage = () => {
  const {
    checklist,
    entries: saved,
    groups,
    merged,
    raid,
  } = Route.useLoaderData();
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
      await updateChecklist({
        data: { entries: addClasses(entries, checklist), raidId: raid.id },
      });
      await router.invalidate({ sync: true });
    },
  });
  const ticked = new Set(entries.map(({ name }) => toNameKey(name)));
  const moving = groups
    .map(({ id, lootedBy, names }) => ({
      id,
      lootedBy,
      names: names.filter((name) => ticked.has(toNameKey(name))),
    }))
    .filter(({ names }) => names.length > 0);

  return (
    <>
      <Link
        className="text-muted-foreground text-sm underline underline-offset-4"
        to="/settings/attendance"
      >
        All raids
      </Link>
      <h2 className="mt-2 text-2xl">{raid.name}</h2>
      <p className="mb-3 text-sm">
        {formatRaidDate(raid.raidDate)}.{" "}
        {isRecorded ? "Saved" : "Not recorded yet"}. Ticked:{" "}
        {describeAttendance(entries)}.
      </p>
      <fieldset
        className="panel min-w-0 p-4"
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
        {moving.map(({ id, lootedBy, names }) => (
          <p className="mt-4 text-sm" key={id}>
            Saving moves {names.join(", ")} here from {formatGroup(lootedBy)},
            because nobody can be in both.
          </p>
        ))}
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
            <span>With nobody ticked, this raid counts as not recorded.</span>
          ) : null}
        </div>
      </fieldset>
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
      {access.readOnly ? null : (
        <RaidGroups groups={groups} merged={merged} raidId={raid.id} />
      )}
    </>
  );
};

/** Moving on to another raid starts with that raid's ticks. */
const ChecklistRoute = () => {
  const { raidId } = Route.useParams();
  return <ChecklistPage key={raidId} />;
};

export const Route = createFileRoute("/_app/settings/attendance/$raidId")({
  component: ChecklistRoute,
  loader: async ({ params }) => {
    const id = Number(params.raidId);
    return orNotFound(
      Number.isSafeInteger(id) ? await getChecklist({ data: id }) : null
    );
  },
});
