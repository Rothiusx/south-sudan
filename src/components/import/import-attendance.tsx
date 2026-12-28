import {
  ChecklistEditor,
  describeAttendance,
} from "#/components/attendance/checklist-editor";
import type {
  AttendanceEntry,
  buildChecklist,
} from "#/lib/attendance/checklist";
import { formatRaidDate } from "#/lib/raid-date";

export interface DateChecklist {
  checklist: ReturnType<typeof buildChecklist>;
  entries: AttendanceEntry[];
  isRecording: boolean;
  raidDate: string;
}

/** One checklist for each date in the import that doesn't have one yet. */
export const ImportAttendance = ({
  checklists,
  onChange,
  onToggle,
}: {
  checklists: DateChecklist[];
  onChange: (raidDate: string, entries: AttendanceEntry[]) => void;
  onToggle: (raidDate: string) => void;
}) =>
  checklists.length === 0 ? null : (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Attendance</h2>
      {checklists.map(({ checklist, entries, isRecording, raidDate }) => (
        <div className="rounded-md border p-3" key={raidDate}>
          <label className="flex items-center gap-2">
            <input
              checked={isRecording}
              onChange={() => {
                onToggle(raidDate);
              }}
              type="checkbox"
            />
            <span className="font-medium">
              Save attendance of {formatRaidDate(raidDate)}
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
                  onChange(raidDate, changed);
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
