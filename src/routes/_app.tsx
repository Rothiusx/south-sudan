import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import backdrop from "#/assets/backdrop-deeps.webp";
import { GuildTabard } from "#/components/guild-tabard";
import { PageHeader } from "#/components/page-header";
import { SignOutButton } from "#/components/sign-out-button";
import { Badge } from "#/components/ui/badge";
import { hasRole } from "#/lib/access";
import { accessQuery } from "#/lib/access-query";

const linkClass =
  "border-y-2 border-transparent py-1 text-foreground/80 transition-colors hover:text-foreground data-[status=active]:border-b-gold data-[status=active]:text-gold";

const NotFound = () => (
  <PageHeader title="Not found">
    <p>This page doesn’t exist, or you can’t see it.</p>
  </PageHeader>
);

const AppLayout = () => {
  const { access } = Route.useRouteContext();
  return (
    <div className="relative isolate min-h-svh overflow-x-clip pb-16">
      {/* The roots below Hyjal's tree. Each page starts above them. */}
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 -z-20 h-lvh bg-cover bg-[60%_100%]"
        style={{
          backgroundImage: `linear-gradient(rgb(7 12 32 / 0.45), rgb(7 12 32 / 0.45)), url(${backdrop})`,
        }}
      />
      <header className="mx-auto max-w-6xl px-4">
        <div className="relative flex flex-wrap items-center gap-x-7 gap-y-1 py-3 pl-16 sm:pl-24">
          <GuildTabard className="absolute top-0 left-0 w-12 drop-shadow-[0_6px_10px_rgb(0_0_0/0.55)] sm:w-18" />
          <span className="font-display text-lg text-white">South Sudan</span>
          <nav className="order-last flex w-full gap-5 text-sm font-medium sm:order-none sm:w-auto">
            <Link className={linkClass} to="/">
              Overview
            </Link>
            <Link className={linkClass} to="/loot">
              Loot
            </Link>
            {hasRole(access.role, "officer") ? (
              <>
                <Link className={linkClass} to="/import">
                  Import
                </Link>
                <Link className={linkClass} to="/settings">
                  Settings
                </Link>
              </>
            ) : null}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden sm:inline">{access.user.name}</span>
            <Badge variant="secondary">{access.role}</Badge>
            <SignOutButton />
          </div>
        </div>
      </header>
      {access.readOnly ? (
        <p className="bg-primary text-primary-foreground px-4 py-2 text-center text-sm">
          Discord can’t be reached, so changes are blocked for now.
        </p>
      ) : null}
      <main className="mx-auto max-w-6xl px-4">
        <Outlet />
      </main>
    </div>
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
