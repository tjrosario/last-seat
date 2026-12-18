/** Every venue is on the East Coast for now. */
export const VENUE_TIME_ZONE = "America/New_York";

/** The instant a wall-clock time happens at the venue, daylight saving included. */
export function atVenue(year: number, month: number, day: number, hour: number, minute = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // The offset is read at a first guess, then again at the result, in case daylight saving changed between the two.
  const first = new Date(wall - offsetMinutes(new Date(wall)) * 60_000);
  return new Date(wall - offsetMinutes(first) * 60_000);
}

/** The venue's offset from UTC at an instant, in minutes: -300 in winter, -240 in summer. */
function offsetMinutes(instant: Date) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName")!.value;
  const [, sign, hours, minutes] = /GMT([+-])(\d{2}):(\d{2})/.exec(name)!;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}

/** The venue's calendar date and clock time for an instant, as numbers. */
export function venueDate(instant: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")), weekday: get("weekday"), hour: Number(get("hour")), minute: Number(get("minute")) };
}

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, weekday: "short", month: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, hour: "numeric", minute: "2-digit" });

/** "Fri, Jan 9" and "7:00 PM", in the venue's time zone. */
export const formatDay = (instant: Date) => DAY.format(instant);
export const formatTime = (instant: Date) => TIME.format(instant);

/** A `datetime-local` value like "2027-01-08T19:00", read as venue time. Null when it isn't one. */
export function fromVenueInput(value: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!parts) return null;
  const [year, month, day, hour, minute] = parts.slice(1).map(Number) as [number, number, number, number, number];
  const instant = atVenue(year, month, day, hour, minute);
  // Reading it back rejects times that don't exist, like Feb 30, 10:75, or 2:30 on the morning clocks spring forward.
  const back = venueDate(instant);
  return back.year === year && back.month === month && back.day === day && back.hour === hour && back.minute === minute ? instant : null;
}
