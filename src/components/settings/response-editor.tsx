import { useMutation } from "@tanstack/react-query";
import type { SubmitEvent } from "react";
import { useState } from "react";

import { ResponseCard } from "#/components/settings/response-card";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { NativeSelect } from "#/components/ui/native-select";
import type { EditedResponses, ResponseUsage } from "#/lib/responses/draft";
import {
  addValue,
  assignName,
  countUses,
  describeEffects,
  findOwner,
  getDefaultDraft,
  responseDraftSchema,
  startEditing,
  toDraft,
} from "#/lib/responses/draft";
import type { ResponseValue } from "#/lib/responses/resolve";
import {
  restoreDefaultResponses,
  updateResponses,
} from "#/lib/responses/responses.functions";

interface ResponseSettings {
  usage: ResponseUsage;
  values: ResponseValue[];
  version: number;
}

const isSame = (a: EditedResponses, b: EditedResponses) =>
  JSON.stringify(toDraft(a)) === JSON.stringify(toDraft(b));

const EffectList = ({ effects }: { effects: string[] }) =>
  effects.length === 0 ? (
    <p className="text-sm">No awards change.</p>
  ) : (
    <ul className="text-sm">
      {effects.map((effect) => (
        <li key={effect}>{effect}</li>
      ))}
    </ul>
  );

const UnknownNames = ({
  edited,
  names,
  onEdit,
}: {
  edited: EditedResponses;
  names: ResponseUsage["names"];
  onEdit: (edited: EditedResponses) => void;
}) => (
  <section className="panel mb-6 p-4">
    <h2 className="font-medium">Unknown names</h2>
    <p className="text-muted-foreground mt-1 text-sm">
      These were found in imports, but don’t belong to a value yet.
    </p>
    <ul className="mt-3 flex flex-col gap-2">
      {names.map(({ count, name }) => (
        <li className="flex flex-wrap items-center gap-3 text-sm" key={name}>
          <span className="font-medium">{name}</span>
          <span className="text-muted-foreground">
            {count} {count === 1 ? "award" : "awards"}
          </span>
          <NativeSelect
            aria-label={`Assign ${name} to a value`}
            className="h-8"
            onChange={(event) => {
              onEdit(assignName(edited, event.target.value, name));
            }}
            value=""
          >
            <option disabled value="">
              Assign to…
            </option>
            {edited.values.map((value) => (
              <option key={value.key} value={value.key}>
                {value.name}
              </option>
            ))}
          </NativeSelect>
        </li>
      ))}
    </ul>
  </section>
);

const ResetToDefaults = ({
  effects,
  isPending,
  onReset,
}: {
  effects: string[];
  isPending: boolean;
  onReset: () => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  return isOpen ? (
    <section className="panel mt-6 flex flex-col gap-3 p-4">
      <h2 className="font-medium">Reset all values to the defaults?</h2>
      <EffectList effects={effects} />
      <div className="flex gap-2">
        <Button
          disabled={isPending}
          onClick={onReset}
          size="sm"
          type="button"
          variant="destructive"
        >
          Reset
        </Button>
        <Button
          onClick={() => {
            setIsOpen(false);
          }}
          size="sm"
          type="button"
          variant="ghost"
        >
          Cancel
        </Button>
      </div>
    </section>
  ) : (
    <Button
      className="mt-6"
      onClick={() => {
        setIsOpen(true);
      }}
      size="sm"
      type="button"
      variant="outline"
    >
      Reset to defaults…
    </Button>
  );
};

export const ResponseEditor = ({
  canReset,
  onRestart,
  settings,
}: {
  canReset: boolean;
  onRestart: () => Promise<void>;
  settings: ResponseSettings;
}) => {
  // `started` stays the same, even when the page loads newer values.
  const [editing, setEditing] = useState(() => ({
    edited: startEditing(settings.values),
    started: settings,
  }));
  const { edited, started } = editing;
  const { values, version } = started;
  const { usage } = settings;

  const setEdited = (changed: EditedResponses) => {
    setEditing({ edited: changed, started });
  };
  const save = useMutation({
    mutationFn: async (action: "reset" | "save") => {
      const result =
        action === "save"
          ? await updateResponses({ data: { draft: toDraft(edited), version } })
          : await restoreDefaultResponses({ data: { version } });
      if (result === "saved") {
        await onRestart();
      }
      return result;
    },
  });
  const reload = useMutation({ mutationFn: onRestart });

  const uses = countUses(values, usage);
  const isChanged = !isSame(edited, startEditing(values));
  const problem = responseDraftSchema.safeParse(toDraft(edited)).error
    ?.issues[0]?.message;
  const isOutdated = save.data === "outdated";
  const unknown = usage.names.filter(({ name }) => !findOwner(edited, name));

  const handleAdd = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("value");
    if (typeof name === "string" && name.trim() !== "") {
      event.currentTarget.reset();
      setEdited(addValue(edited, name));
    }
  };

  return (
    <>
      <p className="text-muted-foreground mb-4 max-w-2xl text-sm">
        Each value collects the RCLootCouncil button names that mean the same.
        Changes also apply to loot that’s already imported.
      </p>
      {unknown.length > 0 ? (
        <UnknownNames edited={edited} names={unknown} onEdit={setEdited} />
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {edited.values.map((value) => (
          <ResponseCard
            edited={edited}
            key={value.key}
            onEdit={setEdited}
            uses={value.id === null ? 0 : (uses.get(value.id) ?? 0)}
            value={value}
          />
        ))}
      </ul>
      <form className="mt-4 flex max-w-sm gap-2" onSubmit={handleAdd}>
        <Input
          aria-label="Name of the new value"
          className="flex-1"
          maxLength={50}
          name="value"
          placeholder="New value"
        />
        <Button type="submit" variant="outline">
          Add value
        </Button>
      </form>
      {isChanged || isOutdated ? (
        <section
          aria-label="Unsaved changes"
          className="border-gold/60 bg-card sticky bottom-2 z-10 mt-6 flex flex-wrap items-end justify-between gap-3 rounded-lg border p-4 shadow-[0_-8px_24px_rgb(5_9_28/0.7)]"
        >
          <div aria-live="polite" className="max-h-40 overflow-y-auto">
            {isOutdated ? (
              <p className="text-sm">
                Someone else changed the responses while you were editing.
                Nothing was saved. Load their changes, then make yours again.
              </p>
            ) : (
              <EffectList effects={describeEffects(values, edited, usage)} />
            )}
            {problem === undefined ? null : (
              <p className="text-destructive-foreground text-sm">{problem}</p>
            )}
          </div>
          {isOutdated ? (
            <Button
              disabled={reload.isPending}
              onClick={() => {
                reload.mutate();
              }}
              type="button"
            >
              Load their changes
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setEdited(startEditing(values));
                  save.reset();
                }}
                type="button"
                variant="ghost"
              >
                Discard
              </Button>
              <Button
                disabled={save.isPending || problem !== undefined}
                onClick={() => {
                  save.mutate("save");
                }}
                type="button"
              >
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          )}
        </section>
      ) : null}
      {save.isError ? (
        <p className="text-destructive-foreground mt-2 text-sm" role="alert">
          Not saved. {save.error.message}
        </p>
      ) : null}
      {canReset ? (
        <ResetToDefaults
          effects={describeEffects(values, getDefaultDraft(values), usage)}
          isPending={save.isPending}
          onReset={() => {
            save.mutate("reset");
          }}
        />
      ) : null}
    </>
  );
};
