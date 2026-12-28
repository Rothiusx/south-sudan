import type { SubmitEvent } from "react";
import { useId } from "react";

import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Textarea } from "#/components/ui/textarea";
import type {
  AttendanceEntry,
  buildChecklist,
  LoggedRaid,
} from "#/lib/attendance/checklist";
import { addNames, setStatus } from "#/lib/attendance/checklist";
import { toNameKey } from "#/lib/name-key";
import { getClassColor } from "#/lib/player-class";

interface Row {
  hint?: string;
  name: string;
  playerClass: string | null;
}

const logsMessages = {
  none: "Warcraft Logs has no raid on this date yet. If the log is uploaded later, open this date under Settings → Attendance.",
  off: null,
  unavailable: "Warcraft Logs can’t be reached right now.",
};

/** What the logs say, and a way to tick everyone in them. */
const LogsNote = ({
  entries,
  logged,
  onChange,
}: {
  entries: AttendanceEntry[];
  logged: LoggedRaid;
  onChange: (entries: AttendanceEntry[]) => void;
}) => {
  if (logged.status !== "found") {
    const message = logsMessages[logged.status];
    return message === null ? null : <p>{message}</p>;
  }
  const { present, strangers } = logged;
  const ticked = new Set(entries.map(({ name }) => toNameKey(name)));
  const missing = present.filter(({ name }) => !ticked.has(toNameKey(name)));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p>
        Warcraft Logs shows {present.length} people.
        {strangers.length > 0
          ? ` ${strangers.length} more were only in a larger raid and are new to the app, so they aren’t ticked.`
          : null}
      </p>
      {missing.length > 0 ? (
        <Button
          onClick={() => {
            onChange(
              addNames(entries, missing.map(({ name }) => name).join("\n"))
            );
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          Tick {missing.length} missing
        </Button>
      ) : null}
    </div>
  );
};

/** Tick who was there, and who of them was on the bench. */
export const ChecklistEditor = ({
  checklist: { appeared, logged, others },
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
    .map(({ name }) => ({ hint: "Added", name, playerClass: null }));
  const strangers = new Set(
    logged.status === "found"
      ? logged.strangers.map(({ name }) => toNameKey(name))
      : []
  );
  const rows: Row[] = [
    ...appeared,
    ...added,
    ...others.map((person) =>
      strangers.has(toNameKey(person.name))
        ? { ...person, hint: "New" }
        : person
    ),
  ];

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
        {logged.status === "found"
          ? "Winners, people who wanted something and people in Warcraft Logs start ticked. Check who is missing."
          : "Winners and people who wanted something start ticked. The export doesn’t include people who passed on everything, so tick them yourself."}
      </p>
      <LogsNote entries={entries} logged={logged} onChange={onChange} />
      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ hint, name, playerClass }) => {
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
                {hint === undefined ? null : (
                  <Badge variant="outline">{hint}</Badge>
                )}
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
        })}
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
