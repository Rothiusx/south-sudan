import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import { PageHeader } from "#/components/page-header";
import { hasRole } from "#/lib/access";

const linkClass =
  "-mb-px border-b-2 border-transparent pb-2 hover:text-foreground data-[status=active]:border-gold data-[status=active]:text-gold";
const activeOptions = { exact: true };

const SettingsLayout = () => {
  const { access } = Route.useRouteContext();
  return (
    <>
      <PageHeader title="Settings" />
      <nav
        aria-label="Settings"
        className="text-foreground/80 mb-6 flex flex-wrap gap-x-5 gap-y-1 border-b text-sm font-medium"
      >
        <Link
          activeOptions={activeOptions}
          className={linkClass}
          to="/settings"
        >
          Responses
        </Link>
        <Link className={linkClass} to="/settings/players">
          Players
        </Link>
        <Link className={linkClass} to="/settings/attendance">
          Attendance
        </Link>
        <Link className={linkClass} to="/settings/visibility">
          Visibility
        </Link>
        <Link className={linkClass} to="/settings/audit">
          Audit log
        </Link>
        {hasRole(access.role, "admin") ? (
          <Link className={linkClass} to="/settings/users">
            Users
          </Link>
        ) : null}
      </nav>
      <Outlet />
    </>
  );
};

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context }) => {
    if (!hasRole(context.access.role, "officer")) {
      redirect({ throw: true, to: "/" });
    }
  },
  component: SettingsLayout,
});
