import { and, asc, count, eq, gt, isNull, or, sql } from "drizzle-orm";
import { atVenue, venueDate } from "../lib/when.ts";
import type { Db } from "./db.ts";
import { DEMO_SEATS, seatLabels } from "./labels.ts";
import { performance, seat, show } from "./schema.ts";
import { available, checkout, hold, schedulePerformances } from "./seats.ts";

/** Made-up productions every visitor sees. The schedule tops itself up, so there is always something coming. */
export const SEEDED_SHOWS = [
  {
    slug: "the-lantern-keeper",
    title: "The Lantern Keeper",
    company: "Maple Ridge Middle School Drama Club",
    venue: "Maple Ridge Auditorium",
    blurb: "A lighthouse keeper's daughter has one stormy night to bring her father's ship home. An original play written by the eighth grade.",
  },
  {
    slug: "spring-fling-revue",
    title: "Spring Fling Revue",
    company: "Harbor View Elementary",
    venue: "Harbor View Gym",
    blurb: "Every grade gets a song, the teachers get a dance, and the principal gets a pie. Bring tissues for the kindergarten finale.",
  },
  {
    slug: "a-midsummer-nights-dream",
    title: "A Midsummer Night's Dream",
    company: "Eastfield High School Players",
    venue: "Eastfield High School Auditorium",
    blurb: "Four lovers, one forest and a fairy king who should know better. Shakespeare's comedy in ninety minutes, with a live string trio.",
  },
] as const;

const UPCOMING = 3;
/** Friday evening, Saturday matinee, Saturday evening, at the venue. */
const WEEKEND = [
  { day: 0, hour: 19 },
  { day: 1, hour: 14 },
  { day: 1, hour: 19 },
];

/** School shows go dark on these dates (month-day), so a weekend touching one is skipped. */
const DARK_DATES = new Set(["12-24", "12-25", "12-26", "12-31", "01-01"]);
const dark = (times: Date[]) =>
  times.some((time) => {
    const { month, day } = venueDate(time);
    return DARK_DATES.has(`${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  });

/** The next Friday after an instant's venue date, never the same day, so a top-up never lands on a weekend already underway. */
function fridayAfter(instant: Date) {
  const { year, month, day, weekday } = venueDate(instant);
  const ahead = (5 - ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday) + 7) % 7 || 7;
  return new Date(Date.UTC(year, month - 1, day + ahead));
}

/** Sells a share of a new performance's seats in small groups, through the same hold and checkout as everyone else. */
async function presell(db: Db, performanceId: string, share: number) {
  const labels = seatLabels(DEMO_SEATS).filter(() => Math.random() < share);
  for (let i = 0, buyer = 0; i < labels.length; buyer++) {
    const group = labels.slice(i, (i += 1 + Math.floor(Math.random() * 4)));
    const held = await hold(db, { performanceId, buyerId: `seed-${buyer}`, labels: group, holdMs: 60_000 });
    if (held.ok) await checkout(db, held.reservationId);
  }
}

/** Creates the seeded shows if they're missing and keeps each one at least three performances ahead. */
export async function ensureSchedule(db: Db, now = new Date()) {
  await db.insert(show).values([...SEEDED_SHOWS]).onConflictDoNothing();
  const seeded = await db.select({ id: show.id, slug: show.slug, title: show.title }).from(show).where(isNull(show.createdBy));
  for (const [index, { id, title }] of seeded.toSorted((a, b) => a.slug.localeCompare(b.slug)).entries()) {
    const upcoming = () => db.$count(performance, and(eq(performance.showId, id), gt(performance.startsAt, now)));
    // A whole weekend commits at once, so a call running alongside sees all of it or none and picks the same slots.
    // A brand-new show opens `index` weeks out, so the seeded shows don't all open on the same weekend.
    const opening = (await db.$count(performance, eq(performance.showId, id))) === 0 ? index : 0;
    for (let week = opening; week < opening + 52 && (await upcoming()) < UPCOMING; week++) {
      const friday = fridayAfter(now);
      friday.setUTCDate(friday.getUTCDate() + week * 7);
      const times = WEEKEND.map(({ day, hour }) => atVenue(friday.getUTCFullYear(), friday.getUTCMonth() + 1, friday.getUTCDate() + day, hour));
      if (dark(times)) continue;
      for (const created of await schedulePerformances(db, { title, showId: id }, times, seatLabels(DEMO_SEATS))) {
        // A failed presell leaves the performance with more seats free; the page still renders.
        await presell(db, created, 0.25 + Math.random() * 0.4).catch((error: unknown) => console.error("presell failed", error));
      }
    }
  }
}

/** Seeded shows are public; a guest's own shows are only visible to that guest. */
export const visibleTo = (viewerId?: string) => or(isNull(show.createdBy), viewerId ? eq(show.createdBy, viewerId) : undefined);

/** When "upcoming" starts, and who is looking. */
export type Lookup = { now?: Date; viewerId?: string };

/** Seats free right now, counted over joined seat rows. */
export const seatsLeft = sql<number>`count(*) filter (where ${available})`.mapWith(Number);

/** Every show the viewer can see with performances still to come, soonest first. */
export async function listShows(db: Db, { now = new Date(), viewerId }: Lookup = {}) {
  return db
    .select({ slug: show.slug, title: show.title, company: show.company, venue: show.venue, next: sql<Date>`min(${performance.startsAt})`.mapWith((v) => new Date(v)), performances: sql<number>`count(distinct ${performance.id})`.mapWith(Number), seatsLeft })
    .from(show)
    .innerJoin(performance, and(eq(performance.showId, show.id), gt(performance.startsAt, now)))
    .innerJoin(seat, eq(seat.performanceId, performance.id))
    .where(visibleTo(viewerId))
    .groupBy(show.id)
    .orderBy(sql`min(${performance.startsAt})`);
}

/** A show and its upcoming performances, with seats left in each. Null when there's no such show or the viewer can't see it. */
export async function getShow(db: Db, slug: string, { now = new Date(), viewerId }: Lookup = {}) {
  const [found] = await db.select().from(show).where(and(eq(show.slug, slug), visibleTo(viewerId)));
  if (!found) return null;
  const performances = await db
    .select({ id: performance.id, startsAt: performance.startsAt, seats: count(), seatsLeft })
    .from(performance)
    .innerJoin(seat, eq(seat.performanceId, performance.id))
    .where(and(eq(performance.showId, found.id), gt(performance.startsAt, now)))
    .groupBy(performance.id)
    .orderBy(asc(performance.startsAt));
  return { ...found, performances: performances.map((p) => ({ ...p, startsAt: p.startsAt! })) };
}
