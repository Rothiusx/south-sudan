import { createFileRoute, redirect } from "@tanstack/react-router";

import { Gate } from "#/components/gate";
import { SignOutButton } from "#/components/sign-out-button";
import { accessQuery } from "#/lib/access-query";

const NoAccessPage = () => {
  const { unavailable } = Route.useRouteContext();
  return (
    <Gate title={unavailable ? "Discord can’t be reached" : "No access"}>
      <p>
        {unavailable
          ? "We couldn’t check your role in our server. Reload in a few minutes."
          : "This is for members of our guild. If you just got your Discord role, reload in 5 minutes."}
      </p>
      <SignOutButton />
    </Gate>
  );
};

export const Route = createFileRoute("/no-access")({
  beforeLoad: async ({ context }) => {
    const access = await context.queryClient.query(accessQuery);
    if (access.status === "signed-out") {
      redirect({ throw: true, to: "/login" });
    }
    if (access.status === "granted") {
      redirect({ throw: true, to: "/" });
    }
    return { unavailable: access.status === "unavailable" };
  },
  component: NoAccessPage,
});
