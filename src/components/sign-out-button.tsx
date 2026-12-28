import { Button } from "#/components/ui/button";
import { authClient } from "#/lib/auth-client";

const signOut = async () => {
  await authClient.signOut();
  // A full page load also clears everything cached in memory.
  window.location.assign("/login");
};

export const SignOutButton = () => (
  <Button
    onClick={() => {
      void signOut();
    }}
    size="sm"
    variant="outline"
  >
    Sign out
  </Button>
);
