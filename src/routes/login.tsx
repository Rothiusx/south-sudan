import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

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
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">South Sudan loot</h1>
      <p className="text-muted-foreground">
        Sign in with the Discord account you use in our server.
      </p>
      <Button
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
    </main>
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
