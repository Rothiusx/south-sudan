import { createFileRoute, redirect } from "@tanstack/react-router";

import { Badge } from "#/components/ui/badge";
import { hasRole } from "#/lib/access";
import { formatDateTime } from "#/lib/raid-date";
import { getUsers } from "#/lib/users/users.functions";

const UsersPage = () => {
  const users = Route.useLoaderData();
  return (
    <>
      <p className="text-muted-foreground max-w-2xl text-sm">
        Everyone who ever signed in, {users.length} so far. Only admins see
        this. “Last seen” can be 5 minutes behind, and up to a day for admins.
      </p>
      <div className="panel mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap tabular-nums">
          <thead className="text-muted-foreground">
            <tr className="border-b [&>th]:px-4 [&>th]:py-2 [&>th]:font-medium">
              <th scope="col">Discord name</th>
              <th scope="col">Role</th>
              <th scope="col">Last seen</th>
              <th scope="col">First sign-in</th>
              <th scope="col">Login</th>
            </tr>
          </thead>
          <tbody>
            {users.map(
              ({ firstSignIn, id, isSignedIn, lastSeen, name, role }) => (
                <tr
                  className="border-border/50 border-b last:border-b-0 [&>td]:px-4 [&>td]:py-2"
                  key={id}
                >
                  <td className="font-medium">{name}</td>
                  <td>
                    <Badge
                      variant={
                        role === null || role === "no access"
                          ? "outline"
                          : "secondary"
                      }
                    >
                      {role ?? "unknown"}
                    </Badge>
                  </td>
                  <td>{formatDateTime(lastSeen)}</td>
                  <td>{formatDateTime(firstSignIn)}</td>
                  <td>{isSignedIn ? "Signed in" : "Signed out"}</td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

export const Route = createFileRoute("/_app/settings/users")({
  beforeLoad: ({ context }) => {
    if (!hasRole(context.access.role, "admin")) {
      redirect({ throw: true, to: "/settings" });
    }
  },
  component: UsersPage,
  loader: async () => await getUsers(),
});
