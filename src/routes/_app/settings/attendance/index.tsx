import { createFileRoute, Link } from "@tanstack/react-router";

import { getAttendanceDates } from "#/lib/attendance/attendance.functions";
import { formatRaidDate } from "#/lib/raid-date";

const AttendancePage = () => {
  const dates = Route.useLoaderData();
  return (
    <>
      <p className="text-muted-foreground max-w-2xl text-sm">
        One checklist per date. Importing a date again never changes a saved
        checklist.
      </p>
      {dates.length === 0 ? (
        <p className="mt-4">No loot imported yet.</p>
      ) : null}
      <ul className="panel divide-border/60 mt-3 divide-y text-sm empty:hidden">
        {dates.map(({ bench, present, raidDate, total }) => (
          <li
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
            key={raidDate}
          >
            <Link
              className="font-medium underline underline-offset-4"
              params={{ raidDate }}
              to="/settings/attendance/$raidDate"
            >
              {formatRaidDate(raidDate)}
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
  loader: async () => await getAttendanceDates(),
});
