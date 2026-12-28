import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { ButtonNames } from "#/components/settings/button-names";
import { ResponseEditor } from "#/components/settings/response-editor";
import { hasRole } from "#/lib/access";
import { getResponseSettings } from "#/lib/responses/responses.functions";

const ResponsesPage = () => {
  const settings = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  // A new key starts the editor again with the values from the server.
  const [revision, setRevision] = useState(0);

  const refresh = async () => {
    await router.invalidate({ sync: true });
  };
  const restart = async () => {
    await refresh();
    setRevision((current) => current + 1);
  };

  return (
    <fieldset className="min-w-0" disabled={access.readOnly}>
      <ResponseEditor
        canReset={hasRole(access.role, "admin")}
        key={revision}
        onRestart={restart}
        settings={settings}
      />
      <ButtonNames
        named={settings.named}
        onChange={refresh}
        unnamed={settings.unnamed}
        values={settings.values}
      />
    </fieldset>
  );
};

export const Route = createFileRoute("/_app/settings/")({
  component: ResponsesPage,
  loader: async () => await getResponseSettings(),
});
