import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { SubmitEvent } from "react";
import { useId, useState } from "react";

import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { NativeSelect } from "#/components/ui/native-select";
import type { DraftValue, EditedResponses } from "#/lib/responses/draft";
import {
  assignName,
  findOwner,
  mergeValue,
  moveValue,
  removeName,
  removeValue,
  updateValue,
} from "#/lib/responses/draft";

interface CardProps {
  edited: EditedResponses;
  onEdit: (edited: EditedResponses) => void;
  value: DraftValue;
}

const AcceptedNames = ({ edited, onEdit, value }: CardProps) => {
  // A name that belongs to another value, until moving it is confirmed.
  const [moving, setMoving] = useState<string>();
  const owner = moving === undefined ? undefined : findOwner(edited, moving);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    if (typeof name !== "string" || name.trim() === "") {
      return;
    }
    event.currentTarget.reset();
    const current = findOwner(edited, name);
    if (!current) {
      onEdit(assignName(edited, value.key, name));
    } else if (current.key !== value.key) {
      setMoving(name.trim());
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-muted-foreground text-xs">Button names</span>
      <ul className="flex flex-wrap gap-1.5">
        {value.names.map((name) => (
          <li
            className="bg-secondary flex items-center gap-1 rounded-md py-0.5 pr-1 pl-2 text-sm"
            key={name}
          >
            {name}
            <Button
              aria-label={`Remove ${name} from ${value.name}`}
              onClick={() => {
                onEdit(removeName(edited, name));
              }}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={handleSubmit}>
        <Input
          aria-label={`Add a button name to ${value.name}`}
          className="h-8 flex-1"
          maxLength={100}
          name="name"
          placeholder="Add a name"
        />
        <Button size="sm" type="submit" variant="outline">
          Add
        </Button>
      </form>
      {moving !== undefined && owner ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
          “{moving}” belongs to {owner.name}. Move it to {value.name}?
          <Button
            onClick={() => {
              onEdit(assignName(edited, value.key, moving));
              setMoving(undefined);
            }}
            size="sm"
            type="button"
          >
            Move
          </Button>
          <Button
            onClick={() => {
              setMoving(undefined);
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            Cancel
          </Button>
        </div>
      ) : null}
    </div>
  );
};

/** `uses` is how many awards have this value now, before saving. */
export const ResponseCard = ({
  edited,
  onEdit,
  uses,
  value,
}: CardProps & { uses: number }) => {
  const id = useId();
  const index = edited.values.indexOf(value);
  const others = edited.values.filter(({ key }) => key !== value.key);

  return (
    <li className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center gap-2">
        <input
          aria-label={`Colour of ${value.name}`}
          className="size-8 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
          onChange={(event) => {
            onEdit(
              updateValue(edited, value.key, { color: event.target.value })
            );
          }}
          type="color"
          value={value.color}
        />
        <Input
          aria-label="Name of this value"
          className="flex-1 font-medium"
          maxLength={50}
          onChange={(event) => {
            onEdit(
              updateValue(edited, value.key, { name: event.target.value })
            );
          }}
          value={value.name}
        />
        <Button
          aria-label={`Move ${value.name} up`}
          disabled={index === 0}
          onClick={() => {
            onEdit(moveValue(edited, value.key, -1));
          }}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <ArrowUp />
        </Button>
        <Button
          aria-label={`Move ${value.name} down`}
          disabled={index === edited.values.length - 1}
          onClick={() => {
            onEdit(moveValue(edited, value.key, 1));
          }}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <ArrowDown />
        </Button>
      </div>
      <AcceptedNames edited={edited} onEdit={onEdit} value={value} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            checked={value.countsAsLoot}
            onChange={(event) => {
              onEdit(
                updateValue(edited, value.key, {
                  countsAsLoot: event.target.checked,
                })
              );
            }}
            type="checkbox"
          />
          Counts as loot
        </label>
        <div className="flex items-center gap-2">
          <label htmlFor={`${id}-visible`}>Visible to</label>
          <NativeSelect
            className="h-8"
            id={`${id}-visible`}
            onChange={(event) => {
              onEdit(
                updateValue(edited, value.key, {
                  visibleTo:
                    event.target.value === "officers" ? "officers" : "members",
                })
              );
            }}
            value={value.visibleTo}
          >
            <option value="members">Members</option>
            <option value="officers">Officers only</option>
          </NativeSelect>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
        <span className="text-muted-foreground">
          {value.id === null
            ? "New"
            : `Used by ${uses} ${uses === 1 ? "award" : "awards"}`}
        </span>
        <div className="flex gap-2">
          <NativeSelect
            aria-label={`Merge ${value.name} into another value`}
            className="h-8"
            onChange={(event) => {
              onEdit(mergeValue(edited, value.key, event.target.value));
            }}
            value=""
          >
            <option disabled value="">
              Merge into…
            </option>
            {others.map(({ key, name }) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </NativeSelect>
          {uses === 0 ? (
            <Button
              onClick={() => {
                onEdit(removeValue(edited, value.key));
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Delete
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
};
