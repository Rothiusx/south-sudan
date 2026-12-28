import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Gate } from "#/components/gate";
import { Button } from "#/components/ui/button";
import { accessQuery } from "#/lib/access-query";
import { authClient } from "#/lib/auth-client";

/** Only paths inside the app, so a link can't send people somewhere else. */
const isLocalPath = (path: string) => /^\/(?![/\\])/u.test(path);

const LoginPage = () => {
  const { error: callbackError, redirect: redirectTo } = Route.useSearch();
  const [error, setError] = useState(callbackError);

  const signIn = async () => {
    const result = await authClient.signIn.social({
      callbackURL: redirectTo ?? "/",
      errorCallbackURL: "/login",
      provider: "discord",
    });
    setError(result.error?.message);
  };

  return (
    <Gate title="South Sudan">
      <p>Sign in with the Discord account you use in our server.</p>
      <Button
        className="h-11 px-8 text-base"
        onClick={() => {
          void signIn();
        }}
      >
        Sign in with Discord
      </Button>
      {error === undefined ? null : (
        <p className="text-destructive-foreground text-sm" role="alert">
          Signing in didn’t work ({error}). Try again.
        </p>
      )}
    </Gate>
  );
};

export const Route = createFileRoute("/login")({
  beforeLoad: async ({ context, search }) => {
    const access = await context.queryClient.query(accessQuery);
    if (access.status !== "signed-out") {
      redirect({ href: search.redirect ?? "/", throw: true });
    }
  },
  component: LoginPage,
  validateSearch: z.object({
    error: z.string().optional().catch(undefined),
    redirect: z.string().refine(isLocalPath).optional().catch(undefined),
  }),
});
