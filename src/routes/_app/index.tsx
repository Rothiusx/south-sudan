import { createFileRoute } from "@tanstack/react-router";

const OverviewPage = () => (
  <>
    <h1 className="text-xl font-semibold">Overview</h1>
    <p className="text-muted-foreground mt-2">No loot imported yet.</p>
  </>
);

export const Route = createFileRoute("/_app/")({ component: OverviewPage });
