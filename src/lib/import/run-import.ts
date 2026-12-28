import {
  getAttendanceContext,
  getLoggedRaids,
  loggedRaidsPerRequest,
} from "#/lib/attendance/attendance.functions";
import { serializeRaid } from "#/lib/raid";

import type { Award, ExportFormat } from "./award";
import { getRaidDate, getRaidKey } from "./award";
import {
  awardsPerRequest,
  beginImport,
  completeImport,
  datesPerRequest,
  getAwardsOnDates,
  getKnown,
  importAwards,
} from "./import.functions";
import type { FinishImportInput } from "./import.server";
import { parseExport } from "./parse-export";

const chunk = <T>(values: T[], size: number) =>
  Array.from({ length: Math.ceil(values.length / size) }, (_, index) =>
    values.slice(index * size, (index + 1) * size)
  );

/** Reads the pasted text and loads what is already stored for its dates. */
export const loadExport = async (text: string) => {
  const parsed = parseExport(text);
  const dates = [
    ...new Set(parsed.awards.map(({ sourceId }) => getRaidDate(sourceId))),
  ];
  const [known, attendance, stored] = await Promise.all([
    getKnown(),
    getAttendanceContext(),
    Promise.all(
      chunk(dates, datesPerRequest).map(
        async (data) => await getAwardsOnDates({ data })
      )
    ),
  ]);
  const recorded = new Set(attendance.recordedRaids.map(serializeRaid));
  const unrecorded = new Map(
    [...parsed.awards, ...stored.flat()]
      .map(
        (award) =>
          [serializeRaid(getRaidKey(award)), getRaidKey(award)] as const
      )
      .filter(([id]) => !recorded.has(id))
  );
  const logged = await Promise.all(
    chunk([...unrecorded.values()], loggedRaidsPerRequest).map(
      async (data) => await getLoggedRaids({ data })
    )
  );
  return {
    attendance: { ...attendance, logged: logged.flat() },
    context: { ...known, stored: stored.flat() },
    parsed,
  };
};

export type LoadedExport = Awaited<ReturnType<typeof loadExport>>;

export interface ConfirmedImport extends Omit<FinishImportInput, "importId"> {
  awards: Award[];
  format: ExportFormat;
}

/** If this fails halfway, importing the same export again completes it. */
export const confirmImport = async ({
  awards,
  format,
  ...rest
}: ConfirmedImport) => {
  const importId = await beginImport({ data: format });
  await Promise.all(
    chunk(awards, awardsPerRequest).map(async (batch) => {
      await importAwards({ data: { awards: batch, importId } });
    })
  );
  return await completeImport({ data: { ...rest, importId } });
};
