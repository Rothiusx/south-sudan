import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import { hasRole } from "#/lib/access";

const activeLinkProps = { className: "text-foreground border-foreground" };
const linkClass = "border-b-2 border-transparent pb-2";
const activeOptions = { exact: true };

const SettingsLayout = () => (
  <>
    <h1 className="text-xl font-semibold">Settings</h1>
    <nav
      aria-label="Settings"
      className="text-muted-foreground mt-3 mb-6 flex flex-wrap gap-x-4 gap-y-1 border-b text-sm"
    >
      <Link
        activeOptions={activeOptions}
        activeProps={activeLinkProps}
        className={linkClass}
        to="/settings"
      >
        Responses
      </Link>
      <Link
        activeProps={activeLinkProps}
        className={linkClass}
        to="/settings/players"
      >
        Players
      </Link>
      <Link
        activeProps={activeLinkProps}
        className={linkClass}
        to="/settings/attendance"
      >
        Attendance
      </Link>
      <Link
        activeProps={activeLinkProps}
        className={linkClass}
        to="/settings/visibility"
      >
        Visibility
      </Link>
      <Link
        activeProps={activeLinkProps}
        className={linkClass}
        to="/settings/audit"
      >
        Audit log
      </Link>
    </nav>
    <Outlet />
  </>
);

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context }) => {
    if (!hasRole(context.access.role, "officer")) {
      redirect({ throw: true, to: "/" });
    }
  },
  component: SettingsLayout,
});
