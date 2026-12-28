import type { SubmitEvent } from "react";
import { useId } from "react";

import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Textarea } from "#/components/ui/textarea";
import type {
  AttendanceEntry,
  buildChecklist,
} from "#/lib/attendance/checklist";
import { addNames, setStatus } from "#/lib/attendance/checklist";
import { toNameKey } from "#/lib/name-key";
import { getClassColor } from "#/lib/player-class";

interface Row {
  isAdded?: boolean;
  name: string;
  playerClass: string | null;
}

/** Tick who was there, and who of them was on the bench. */
export const ChecklistEditor = ({
  checklist: { appeared, others },
  entries,
  onChange,
}: {
  checklist: ReturnType<typeof buildChecklist>;
  entries: AttendanceEntry[];
  onChange: (entries: AttendanceEntry[]) => void;
}) => {
  const id = useId();
  const statuses = new Map(
    entries.map(({ name, status }) => [toNameKey(name), status])
  );
  const listed = new Set(
    [...appeared, ...others].map(({ name }) => toNameKey(name))
  );
  const added: Row[] = entries
    .filter(({ name }) => !listed.has(toNameKey(name)))
    .map(({ name }) => ({ isAdded: true, name, playerClass: null }));

  const handleAdd = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const names = new FormData(event.currentTarget).get("names");
    if (typeof names === "string") {
      event.currentTarget.reset();
      onChange(addNames(entries, names));
    }
  };

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground max-w-2xl">
        Winners and people who wanted something start ticked. The export doesn’t
        include people who passed on everything, so tick them yourself.
      </p>
      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {[...appeared, ...added, ...others].map(
          ({ isAdded = false, name, playerClass }: Row) => {
            const status = statuses.get(toNameKey(name));
            return (
              <li
                className="flex min-h-8 items-center gap-3"
                key={toNameKey(name)}
              >
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    checked={status !== undefined}
                    onChange={(event) => {
                      onChange(
                        setStatus(
                          entries,
                          name,
                          event.target.checked ? "present" : null
                        )
                      );
                    }}
                    type="checkbox"
                  />
                  <span
                    className="truncate"
                    style={{ color: getClassColor(playerClass) }}
                  >
                    {name}
                  </span>
                  {isAdded ? <Badge variant="outline">Added</Badge> : null}
                </label>
                {status === undefined ? null : (
                  <label className="text-muted-foreground flex items-center gap-1.5">
                    <input
                      aria-label={`${name} was on the bench`}
                      checked={status === "bench"}
                      onChange={(event) => {
                        onChange(
                          setStatus(
                            entries,
                            name,
                            event.target.checked ? "bench" : "present"
                          )
                        );
                      }}
                      type="checkbox"
                    />
                    Bench
                  </label>
                )}
              </li>
            );
          }
        )}
      </ul>
      <form className="flex max-w-md flex-col gap-2" onSubmit={handleAdd}>
        <label htmlFor={id}>Add missing people, one name per line</label>
        <Textarea
          className="min-h-20"
          id={id}
          name="names"
          placeholder="Firstname Surname"
          required
        />
        <p className="text-muted-foreground">
          Check the spelling. A name the app doesn’t know becomes a new
          character.
        </p>
        <Button
          className="self-start"
          size="sm"
          type="submit"
          variant="outline"
        >
          Add names
        </Button>
      </form>
    </div>
  );
};

/** "24 present, 2 on the bench" */
export const describeAttendance = (entries: AttendanceEntry[]) => {
  const bench = entries.filter(({ status }) => status === "bench").length;
  const present = `${entries.length - bench} present`;
  return bench === 0 ? present : `${present}, ${bench} on the bench`;
};
