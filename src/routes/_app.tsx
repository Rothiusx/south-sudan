import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import { SignOutButton } from "#/components/sign-out-button";
import { Badge } from "#/components/ui/badge";
import { hasRole } from "#/lib/access";
import { accessQuery } from "#/lib/access-query";

const activeLinkProps = { className: "text-foreground" };

const NotFound = () => (
  <>
    <h1 className="text-xl font-semibold">Not found</h1>
    <p className="text-muted-foreground mt-2">
      This page doesn’t exist, or you can’t see it.
    </p>
  </>
);

const AppLayout = () => {
  const { access } = Route.useRouteContext();
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-semibold">South Sudan</span>
          <nav className="text-muted-foreground flex gap-4 text-sm">
            <Link activeProps={activeLinkProps} to="/">
              Overview
            </Link>
            <Link activeProps={activeLinkProps} to="/loot">
              Loot
            </Link>
            {hasRole(access.role, "officer") ? (
              <>
                <Link activeProps={activeLinkProps} to="/import">
                  Import
                </Link>
                <Link activeProps={activeLinkProps} to="/settings">
                  Settings
                </Link>
              </>
            ) : null}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span>{access.user.name}</span>
            <Badge variant="secondary">{access.role}</Badge>
            <SignOutButton />
          </div>
        </div>
      </header>
      {access.readOnly ? (
        <p className="bg-muted border-b px-4 py-2 text-center text-sm">
          Discord can’t be reached, so changes are blocked for now.
        </p>
      ) : null}
      <main className="mx-auto max-w-6xl p-4">
        <Outlet />
      </main>
    </>
  );
};

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const access = await context.queryClient.query(accessQuery);
    if (access.status === "granted") {
      return { access };
    }
    if (access.status === "signed-out") {
      redirect({
        search: { redirect: location.href },
        throw: true,
        to: "/login",
      });
    }
    redirect({ throw: true, to: "/no-access" });
    // `redirect` always throws here, but its type doesn't say so.
    throw new Error("Unreachable");
  },
  component: AppLayout,
  notFoundComponent: NotFound,
});
