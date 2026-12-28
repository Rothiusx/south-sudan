import { createFileRoute, Link } from "@tanstack/react-router";

import { getAttendanceRaids } from "#/lib/attendance/attendance.functions";
import { formatRaidDate } from "#/lib/raid-date";

const AttendancePage = () => {
  const raids = Route.useLoaderData();
  return (
    <>
      <p className="text-muted-foreground max-w-2xl text-sm">
        One checklist per raid. Importing a raid again never changes a saved
        checklist.
      </p>
      {raids.length === 0 ? (
        <p className="mt-4">No loot imported yet.</p>
      ) : null}
      <ul className="panel divide-border/60 mt-3 divide-y text-sm empty:hidden">
        {raids.map(({ bench, id, name, present, raidDate, total }) => (
          <li
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
            key={id}
          >
            <span>{formatRaidDate(raidDate)}</span>
            <Link
              className="font-medium underline underline-offset-4"
              params={{ raidId: String(id) }}
              to="/settings/attendance/$raidId"
            >
              {name}
            </Link>
            <span className="text-muted-foreground">
              {total === 0
                ? "Not recorded"
                : `${present} present, ${bench} on the bench`}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
};

export const Route = createFileRoute("/_app/settings/attendance/")({
  component: AttendancePage,
  loader: async () => await getAttendanceRaids(),
});
