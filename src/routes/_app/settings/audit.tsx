import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { getAuditLog } from "#/lib/audit/audit.functions";
import { formatDateTime } from "#/lib/raid-date";

const AuditPage = () => {
  const { entries, older } = Route.useLoaderData();
  return (
    <>
      <p className="text-muted-foreground text-sm">
        Every change to settings and awards, newest first.
      </p>
      {entries.length === 0 ? <p className="mt-4">No changes yet.</p> : null}
      <ol className="panel divide-border/60 mt-3 divide-y text-sm empty:hidden">
        {entries.map(({ action, actor, at, changes, id, kind, name }) => (
          <li className="px-4 py-3" key={id}>
            <p className="flex flex-wrap gap-x-3">
              <span className="text-muted-foreground tabular-nums">
                {formatDateTime(at)}
              </span>
              <span className="font-medium">{actor}</span>
              <span>
                {action} {name === kind ? kind : `${kind}: ${name}`}
              </span>
            </p>
            <ul className="mt-1">
              {changes.map(({ field, from, to }) => (
                <li className="break-words" key={field}>
                  <span className="text-muted-foreground">{field}: </span>
                  {from} → {to}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {older === undefined ? null : (
        <Link
          className="mt-4 inline-block underline underline-offset-4"
          search={{ before: older }}
          to="/settings/audit"
        >
          Older changes
        </Link>
      )}
    </>
  );
};

export const Route = createFileRoute("/_app/settings/audit")({
  component: AuditPage,
  loader: async ({ deps }) => await getAuditLog({ data: deps }),
  loaderDeps: ({ search }) => ({ before: search.before }),
  validateSearch: z.object({
    before: z.number().int().optional().catch(undefined),
  }),
});
