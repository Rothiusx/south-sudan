import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import type { SubmitEvent } from "react";
import { useId } from "react";

import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { NativeSelect } from "#/components/ui/native-select";
import { updateCorrection } from "#/lib/loot/loot.functions";
import type { AwardDetails } from "#/lib/loot/loot.server";

const appRoute = getRouteApi("/_app");

export const CorrectionForm = ({
  awardId,
  details,
}: {
  awardId: number;
  details: NonNullable<AwardDetails["officer"]>;
}) => {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { access } = appRoute.useRouteContext();
  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const value = form.get("value");
      const reason = form.get("reason");
      await updateCorrection({
        data: {
          awardId,
          excluded: form.has("excluded"),
          reason: typeof reason === "string" ? reason : "",
          valueId: value === "" ? null : Number(value),
        },
      });
      await Promise.all([
        router.invalidate({ sync: true }),
        queryClient.invalidateQueries({ queryKey: ["award", awardId] }),
      ]);
    },
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(new FormData(event.currentTarget));
  };

  return (
    <form className="border-t pt-3" onSubmit={handleSubmit}>
      <fieldset
        className="flex flex-wrap items-end gap-3"
        disabled={access.readOnly || save.isPending}
      >
        <legend className="mb-2 font-medium">Correct this award</legend>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-value`}>Response</label>
          <NativeSelect
            defaultValue={details.correction.valueId ?? ""}
            id={`${id}-value`}
            name="value"
          >
            <option value="">From the export ({details.rawResponse})</option>
            {details.values.map((value) => (
              <option key={value.id} value={value.id}>
                {value.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor={`${id}-reason`}>Reason (officers only)</label>
          <Input
            defaultValue={details.correction.reason}
            id={`${id}-reason`}
            maxLength={500}
            name="reason"
          />
        </div>
        <label className="flex h-9 items-center gap-2">
          <input
            defaultChecked={details.correction.excluded}
            name="excluded"
            type="checkbox"
          />
          Leave out of the totals
        </label>
        <Button type="submit" variant="outline">
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </fieldset>
      {save.isSuccess ? <output className="mt-2 block">Saved.</output> : null}
      {save.isError ? (
        <p className="text-destructive-foreground mt-2" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
    </form>
  );
};
