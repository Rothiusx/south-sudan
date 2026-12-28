import {
  ChecklistEditor,
  describeAttendance,
} from "#/components/attendance/checklist-editor";
import type { AttendanceEntry } from "#/lib/attendance/checklist";
import type { getImportChecklists } from "#/lib/import/import-checklists";
import { formatRaidDate } from "#/lib/raid-date";

type ImportChecklist = ReturnType<typeof getImportChecklists>[number];

interface RaidChecklist extends Omit<ImportChecklist, "entries"> {
  entries: AttendanceEntry[];
  isRecording: boolean;
}

/** One checklist for each raid in the import that doesn't have one yet. */
export const ImportAttendance = ({
  checklists,
  onChange,
  onToggle,
}: {
  checklists: RaidChecklist[];
  onChange: (id: string, entries: AttendanceEntry[]) => void;
  onToggle: (id: string) => void;
}) =>
  checklists.length === 0 ? null : (
    <section className="flex flex-col gap-3">
      <h2 className="mt-2 text-2xl">Attendance</h2>
      {checklists.map(({ checklist, entries, id, isRecording, name, raid }) => (
        <div className="panel p-4" key={id}>
          <label className="flex items-center gap-2">
            <input
              checked={isRecording}
              onChange={() => {
                onToggle(id);
              }}
              type="checkbox"
            />
            <span className="font-medium">Save attendance of {name}</span>
            <span className="text-muted-foreground text-sm">
              {formatRaidDate(raid.raidDate)}
            </span>
          </label>
          {isRecording ? (
            <details className="mt-2" open>
              <summary className="cursor-pointer py-1 text-sm">
                {describeAttendance(entries)}
              </summary>
              <ChecklistEditor
                checklist={checklist}
                entries={entries}
                onChange={(changed) => {
                  onChange(id, changed);
                }}
              />
            </details>
          ) : (
            <p className="text-muted-foreground mt-1 text-sm">
              Stays “Not recorded”. You can fill it in later under Settings.
            </p>
          )}
        </div>
      ))}
    </section>
  );
