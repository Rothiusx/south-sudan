import { useMutation } from "@tanstack/react-query";
import type { SubmitEvent } from "react";
import { useId } from "react";

import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { formatRaidDate } from "#/lib/raid-date";
import type { ResponseValue } from "#/lib/responses/resolve";
import { defaultTypeCode } from "#/lib/responses/resolve";
import { updateButtonName } from "#/lib/responses/responses.functions";
import type {
  ButtonNameInput,
  NamedButton,
  UnnamedButton,
} from "#/lib/responses/responses.server";

const describeButton = ({
  lootedBy,
  responseId,
  typeCode,
}: Pick<UnnamedButton, "lootedBy" | "responseId" | "typeCode">) => {
  const looter = lootedBy ?? "an unknown master looter";
  const type = typeCode === defaultTypeCode ? "" : ` (${typeCode})`;
  return `Button ${responseId}${type} of ${looter}`;
};

/** Buttons where the export only has a number and no name. */
export const ButtonNames = ({
  named,
  onChange,
  unnamed,
  values,
}: {
  named: NamedButton[];
  onChange: () => Promise<void>;
  unnamed: UnnamedButton[];
  values: ResponseValue[];
}) => {
  const listId = useId();
  const save = useMutation({
    mutationFn: async (data: ButtonNameInput) => {
      await updateButtonName({ data });
      await onChange();
    },
  });

  if (named.length === 0 && unnamed.length === 0) {
    return null;
  }
  return (
    <section className="mt-8 border-t pt-6">
      <h2 className="font-medium">Buttons without a name</h2>
      <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
        The export only has a number for these. The same number can mean
        something else for each master looter. A name is saved right away.
      </p>
      <datalist id={listId}>
        {values
          .flatMap(({ names }) => names)
          .map((name) => (
            <option key={name}>{name}</option>
          ))}
      </datalist>
      <ul className="mt-3 flex flex-col gap-3 text-sm">
        {unnamed.map(({ count, lootedBy, raidDates, responseId, typeCode }) => {
          const title = describeButton({ lootedBy, responseId, typeCode });
          const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            const label = new FormData(event.currentTarget).get("label");
            if (lootedBy !== null && typeof label === "string") {
              save.mutate({ label, lootedBy, responseId, typeCode });
            }
          };
          return (
            <li className="flex flex-wrap items-center gap-3" key={title}>
              <span>
                <span className="font-medium">{title}</span>
                <span className="text-muted-foreground">
                  , pressed {count} {count === 1 ? "time" : "times"} on{" "}
                  {raidDates.map(formatRaidDate).join(", ")}
                </span>
              </span>
              {lootedBy === null ? null : (
                <form className="flex gap-2" onSubmit={handleSubmit}>
                  <Input
                    aria-label={`Name of ${title}`}
                    className="h-8"
                    list={listId}
                    maxLength={100}
                    name="label"
                    placeholder="Name"
                    required
                  />
                  <Button
                    disabled={save.isPending}
                    size="sm"
                    type="submit"
                    variant="outline"
                  >
                    Save name
                  </Button>
                </form>
              )}
            </li>
          );
        })}
        {named.map(({ label, lootedBy, responseId, typeCode }) => {
          const title = describeButton({ lootedBy, responseId, typeCode });
          return (
            <li
              className="flex flex-wrap items-center gap-3"
              key={`${title} ${label}`}
            >
              <span>
                <span className="font-medium">{title}</span> is named “{label}”
              </span>
              <Button
                disabled={save.isPending}
                onClick={() => {
                  save.mutate({ label: null, lootedBy, responseId, typeCode });
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                Remove name
              </Button>
            </li>
          );
        })}
      </ul>
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
    </section>
  );
};
