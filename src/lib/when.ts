/** Every venue is on the East Coast for now. */
export const VENUE_TIME_ZONE = "America/New_York";

/** The instant a wall-clock time happens at the venue, daylight saving included. */
export function atVenue(year: number, month: number, day: number, hour: number, minute = 0) {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(guess)
    .find((part) => part.type === "timeZoneName")!.value; // "GMT-05:00" or "GMT-04:00"
  const [, sign, hours, minutes] = /GMT([+-])(\d{2}):(\d{2})/.exec(offset)!;
  const shift = (sign === "-" ? 1 : -1) * (Number(hours) * 60 + Number(minutes));
  return new Date(guess.getTime() + shift * 60_000);
}

/** The venue's calendar date for an instant, as numbers. */
export function venueDate(instant: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")), weekday: get("weekday") };
}

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, weekday: "short", month: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: VENUE_TIME_ZONE, hour: "numeric", minute: "2-digit" });

/** "Fri, Jan 9" and "7:00 PM", in the venue's time zone. */
export const formatDay = (instant: Date) => DAY.format(instant);
export const formatTime = (instant: Date) => TIME.format(instant);
