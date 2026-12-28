const timeZone = "Europe/Prague";
/** A night past midnight stays one date until this hour. */
const cutoffHour = 6;

const partsFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  hour: "numeric",
  hourCycle: "h23",
  month: "numeric",
  timeZone,
  year: "numeric",
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  weekday: "short",
  year: "numeric",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone,
});

/** The raid date (YYYY-MM-DD) that a moment belongs to. */
export const toRaidDate = (moment: Date) => {
  const parts = new Map(
    partsFormat
      .formatToParts(moment)
      .map(({ type, value }) => [type, Number(value)])
  );
  const day = parts.get("day") ?? 0;
  const isNightBefore = (parts.get("hour") ?? 0) < cutoffHour;
  return new Date(
    Date.UTC(
      parts.get("year") ?? 0,
      (parts.get("month") ?? 0) - 1,
      isNightBefore ? day - 1 : day
    )
  )
    .toISOString()
    .slice(0, 10);
};

/** "2026-12-27" -> "Sun, 27 Dec 2026" */
export const formatRaidDate = (raidDate: string) =>
  dateFormat.format(new Date(raidDate));

export const formatDateTime = (moment: Date) => dateTimeFormat.format(moment);
