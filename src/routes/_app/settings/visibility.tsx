import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { getSettings, updateSettings } from "#/lib/settings.functions";

const visibilityOptions = [
  { label: "Members", value: "members" },
  { label: "Officers only", value: "officers" },
] as const;

const VisibilityPage = () => {
  const settings = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const save = useMutation({
    mutationFn: async (
      contendersVisibleTo: (typeof visibilityOptions)[number]["value"]
    ) => {
      await updateSettings({ data: { contendersVisibleTo } });
      await router.invalidate({ sync: true });
    },
  });

  return (
    <>
      <fieldset
        className="mt-4 flex flex-col gap-2"
        disabled={save.isPending || access.readOnly}
      >
        <legend className="mb-2 font-medium">
          Who can see who else wanted an item
        </legend>
        {visibilityOptions.map(({ label, value }) => (
          <label className="flex items-center gap-2" key={value}>
            <input
              checked={settings.contendersVisibleTo === value}
              name="contenders-visible-to"
              onChange={() => {
                save.mutate(value);
              }}
              type="radio"
              value={value}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/settings/visibility")({
  component: VisibilityPage,
  loader: async () => await getSettings(),
});
