import { useMutation } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";

import { Button } from "#/components/ui/button";
import type { AttendanceEntry } from "#/lib/attendance/checklist";
import { addClasses } from "#/lib/attendance/checklist";
import { getAwardedAt } from "#/lib/import/award";
import { getImportChecklists } from "#/lib/import/import-checklists";
import type { ImportCounts } from "#/lib/import/import.server";
import type { DateGroup, Preview } from "#/lib/import/preview";
import { buildPreview, countSmall, groupByDate } from "#/lib/import/preview";
import type { LoadedExport } from "#/lib/import/run-import";
import { confirmImport } from "#/lib/import/run-import";
import { formatDateTime, formatRaidDate } from "#/lib/raid-date";

import { AwardLine } from "./award-line";
import { ImportAttendance } from "./import-attendance";

/** Returns a copy with `value` added or taken out. */
const toggle = (values: ReadonlySet<string>, value: string) => {
  const next = new Set(values);
  if (!next.delete(value)) {
    next.add(value);
  }
  return next;
};

const Group = ({
  children,
  count,
  hint,
  open = false,
  title,
}: {
  children: ReactNode;
  count: number;
  hint?: string;
  open?: boolean;
  title: string;
}) =>
  count === 0 ? null : (
    <details className="panel p-4" open={open}>
      <summary className="cursor-pointer font-medium">
        {title} ({count})
      </summary>
      {hint === undefined ? null : (
        <p className="text-muted-foreground mt-2 text-sm">{hint}</p>
      )}
      <ul className="mt-2 flex flex-col gap-1.5 text-sm">{children}</ul>
    </details>
  );

const DatePicker = ({
  dates,
  groups,
  onToggle,
}: {
  dates: ReadonlySet<string>;
  groups: DateGroup[];
  onToggle: (raidDate: string) => void;
}) => (
  <fieldset className="panel flex flex-col gap-2 p-4">
    <legend className="float-left mb-2 w-full font-medium">
      Dates to import
    </legend>
    {groups.map(({ count, ignored, raidDate, raids }) => (
      <label className="flex items-start gap-2" key={raidDate}>
        <input
          checked={dates.has(raidDate)}
          className="mt-1.5"
          onChange={() => {
            onToggle(raidDate);
          }}
          type="checkbox"
        />
        <span>
          {formatRaidDate(raidDate)}
          <span className="text-muted-foreground block text-sm">
            {count} awards{ignored ? ". Left out last time" : null}
          </span>
          {raids.map((name) => (
            <span className="text-muted-foreground block text-sm" key={name}>
              {name}
            </span>
          ))}
        </span>
      </label>
    ))}
  </fieldset>
);

const Warnings = ({
  preview,
  unreadable,
}: {
  preview: Preview;
  unreadable: number;
}) => (
  <>
    {unreadable > 0 ? (
      <p className="text-sm" role="alert">
        {unreadable} entries couldn’t be read and are left out.
      </p>
    ) : null}
    <Group
      count={preview.conflicts.length}
      hint="These are already stored with a different item. They won’t be imported."
      open
      title="Conflicts"
    >
      {preview.conflicts.map(({ award, stored }) => (
        <li key={award.sourceId}>
          <AwardLine award={award} />
          <span className="text-muted-foreground">
            Stored: {stored.itemName}
          </span>
        </li>
      ))}
    </Group>
    <Group
      count={preview.unknownResponses.length}
      hint="No response in the settings has these button names yet. They're imported, and show up as Unknown until you assign them under Settings → Responses."
      open
      title="Unknown button names"
    >
      {preview.unknownResponses.map(({ count, name }) => (
        <li key={name}>
          {name}, {count} {count === 1 ? "award" : "awards"}
        </li>
      ))}
    </Group>
  </>
);

const TickList = ({
  onToggle,
  rows,
  ticked,
}: {
  onToggle: (sourceId: string) => void;
  rows: { award: ComponentProps<typeof AwardLine>["award"]; label?: string }[];
  ticked: ReadonlySet<string>;
}) =>
  rows.map(({ award, label }) => (
    <li key={award.sourceId}>
      <label className="flex items-start gap-2">
        <input
          checked={ticked.has(award.sourceId)}
          className="mt-1"
          onChange={() => {
            onToggle(award.sourceId);
          }}
          type="checkbox"
        />
        <span>
          <AwardLine award={award} />
          {label}
        </span>
      </label>
    </li>
  ));

/** Preview of an export that was read. Nothing is saved until it's confirmed. */
export const ImportReview = ({
  loaded: { attendance, context, parsed },
  onCancel,
  onDone,
}: {
  loaded: LoadedExport;
  onCancel: () => void;
  onDone: (counts: ImportCounts) => Promise<void>;
}) => {
  const [includeSmall, setIncludeSmall] = useState(false);
  const groups = groupByDate(parsed, context, includeSmall);
  // These hold what the officer switched, compared with the default.
  const [switchedDates, setSwitchedDates] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [switchedRemovals, setSwitchedRemovals] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [restore, setRestore] = useState<ReadonlySet<string>>(new Set());
  const [skippedLists, setSkippedLists] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [editedLists, setEditedLists] = useState<
    ReadonlyMap<string, AttendanceEntry[]>
  >(new Map());

  const dates = new Set(
    groups
      .filter(
        ({ ignored, raidDate }) => ignored === switchedDates.has(raidDate)
      )
      .map(({ raidDate }) => raidDate)
  );
  const preview = buildPreview(parsed, context, { dates, includeSmall });
  const remove = new Set(
    [
      ...preview.missing.map(({ looksLikeReaward, stored }) => ({
        isDefault: looksLikeReaward,
        sourceId: stored.sourceId,
      })),
      // Once stored, it was seen before, so it's only removed on purpose.
      ...preview.repeated.map(({ award, isNew }) => ({
        isDefault: isNew,
        sourceId: award.sourceId,
      })),
    ]
      .filter(
        ({ isDefault, sourceId }) =>
          isDefault !== switchedRemovals.has(sourceId)
      )
      .map(({ sourceId }) => sourceId)
  );
  const restored = preview.removedEarlier.filter(({ sourceId }) =>
    restore.has(sourceId)
  );
  const checklists = getImportChecklists({
    ...attendance,
    awards: preview.included,
    dates,
    stored: context.stored,
  }).map((list) => ({
    ...list,
    entries: editedLists.get(list.id) ?? list.entries,
    isRecording: !skippedLists.has(list.id),
  }));
  const recorded = checklists.filter(
    ({ entries, isRecording }) => isRecording && entries.length > 0
  );
  const hasWork =
    preview.new.length +
      preview.changed.length +
      preview.ignore.length +
      remove.size +
      restored.length +
      recorded.length >
    0;

  const confirm = useMutation({
    mutationFn: async () => {
      const counts = await confirmImport({
        attendance: recorded.map(({ checklist, entries, raid }) => ({
          entries: addClasses(entries, checklist),
          raid,
        })),
        awards: [...preview.new, ...preview.changed.map(({ award }) => award)],
        format: parsed.format,
        ignore: preview.ignore,
        remove: [...remove],
        restore: restored.map(({ sourceId }) => sourceId),
      });
      await onDone(counts);
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <DatePicker
        dates={dates}
        groups={groups}
        onToggle={(raidDate) => {
          setSwitchedDates((switched) => toggle(switched, raidDate));
        }}
      />
      <label className="flex items-center gap-2">
        <input
          checked={includeSmall}
          onChange={() => {
            setIncludeSmall((included) => !included);
          }}
          type="checkbox"
        />
        Include raids smaller than 20 players ({countSmall(parsed)} awards)
      </label>

      <h2 className="mt-2 text-2xl">
        {preview.new.length} new, {preview.changed.length} changed,{" "}
        {preview.unchanged} unchanged
      </h2>
      <Warnings preview={preview} unreadable={parsed.unreadable} />
      <Group
        count={preview.repeated.length}
        hint="The same player got the same item twice on one date, which the addon sometimes does by mistake. Ticked ones are removed, and stay removed when you import again. Untick it if they really got two, such as a pair of weapons."
        open
        title="Awarded twice"
      >
        <TickList
          onToggle={(sourceId) => {
            setSwitchedRemovals((switched) => toggle(switched, sourceId));
          }}
          rows={preview.repeated.map(({ award, first }) => ({
            award,
            label: `First awarded ${formatDateTime(getAwardedAt(first.sourceId))}`,
          }))}
          ticked={remove}
        />
      </Group>
      <Group
        count={preview.missing.length}
        hint="These are stored, but not in this export. Tick the ones to remove. You can restore them later."
        open
        title="Missing from this export"
      >
        <TickList
          onToggle={(sourceId) => {
            setSwitchedRemovals((switched) => toggle(switched, sourceId));
          }}
          rows={preview.missing.map(({ looksLikeReaward, stored }) => ({
            award: stored,
            label: looksLikeReaward ? "Looks like a re-award" : undefined,
          }))}
          ticked={remove}
        />
      </Group>
      <Group
        count={preview.removedEarlier.length}
        hint="Tick the ones to restore."
        title="Removed earlier"
      >
        <TickList
          onToggle={(sourceId) => {
            setRestore((ticked) => toggle(ticked, sourceId));
          }}
          rows={preview.removedEarlier.map((award) => ({ award }))}
          ticked={restore}
        />
      </Group>
      <Group
        count={preview.newCharacters.length}
        hint="Not seen before. Each gets their own player, which you can link later."
        title="New characters"
      >
        {preview.newCharacters.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </Group>
      <Group count={preview.changed.length} title="Changed awards">
        {preview.changed.map(({ award, changes }) => (
          <li key={award.sourceId}>
            <AwardLine award={award} />
            <span className="text-muted-foreground">
              {changes
                .map(({ after, before, label }) =>
                  before === after
                    ? `${label} updated`
                    : `${label}: ${before} → ${after}`
                )
                .join(", ")}
            </span>
          </li>
        ))}
      </Group>
      <Group count={preview.new.length} title="New awards">
        {preview.new.map((award) => (
          <li key={award.sourceId}>
            <AwardLine award={award} />
          </li>
        ))}
      </Group>

      <ImportAttendance
        checklists={checklists}
        onChange={(id, entries) => {
          setEditedLists((edited) => new Map(edited).set(id, entries));
        }}
        onToggle={(id) => {
          setSkippedLists((skipped) => toggle(skipped, id));
        }}
      />

      {preview.ignore.length > 0 ? (
        <p className="text-muted-foreground text-sm">
          {preview.ignore.length} awards on dates you didn’t tick are left out.
          Those dates stay unticked next time.
        </p>
      ) : null}
      {confirm.isError ? (
        <p className="text-destructive-foreground text-sm" role="alert">
          The import didn’t finish: {confirm.error.message} Read the export
          again to continue.
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button
          disabled={!hasWork || confirm.isPending || confirm.isError}
          onClick={() => {
            confirm.mutate();
          }}
        >
          {confirm.isPending ? "Importing…" : "Confirm import"}
        </Button>
        <Button
          disabled={confirm.isPending}
          onClick={onCancel}
          variant="outline"
        >
          Start over
        </Button>
        {hasWork ? null : (
          <span className="text-muted-foreground text-sm">
            Nothing to import.
          </span>
        )}
      </div>
    </div>
  );
};
