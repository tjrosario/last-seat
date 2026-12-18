import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { sweepGuests } from "../src/auth/guests.ts";
import { user } from "../src/auth/schema.ts";
import type { Db } from "../src/booking/db.ts";
import { seatLabels } from "../src/booking/labels.ts";
import { open } from "../src/booking/migrate.ts";
import { performance, reservation, seat, show, ticket } from "../src/booking/schema.ts";
import { checkout, hold, schedulePerformances } from "../src/booking/seats.ts";
import { ensureSchedule, getShow, listShows, SEEDED_SHOWS } from "../src/booking/shows.ts";
import { atVenue, formatDay, formatTime } from "../src/lib/when.ts";

let db: Db;
let close: () => Promise<void>;
// Far enough ahead that nothing here touches the schedule the app shows today.
const FUTURE = new Date("2031-03-03T12:00:00Z");

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(async () => {
  await db.delete(performance).where(gt(performance.startsAt, new Date("2031-01-01T00:00:00Z")));
  await close();
});

test("venue times follow daylight saving", () => {
  expect(atVenue(2031, 1, 10, 19).toISOString()).toBe("2031-01-11T00:00:00.000Z");
  expect(atVenue(2031, 7, 11, 19).toISOString()).toBe("2031-07-11T23:00:00.000Z");
  expect(formatDay(atVenue(2031, 7, 11, 19))).toBe("Fri, Jul 11");
  expect(formatTime(atVenue(2031, 7, 11, 14))).toBe("2:00 PM");
});

test("the schedule keeps every seeded show three performances ahead, on a Friday and Saturday, without duplicates", async () => {
  await Promise.all([ensureSchedule(db, FUTURE), ensureSchedule(db, FUTURE)]);
  await ensureSchedule(db, FUTURE);
  const seeded = await db.select({ id: show.id }).from(show).where(isNull(show.createdBy));
  expect(seeded.length).toBe(SEEDED_SHOWS.length);
  for (const { id } of seeded) {
    const ahead = await db.select({ startsAt: performance.startsAt }).from(performance).where(and(eq(performance.showId, id), gt(performance.startsAt, FUTURE)));
    expect(ahead).toHaveLength(3);
    for (const { startsAt } of ahead) expect(["Fri", "Sat"]).toContain(formatDay(startsAt!).slice(0, 3));
  }
});

test("new performances start partly sold, never oversold", async () => {
  const shows = await listShows(db, FUTURE);
  expect(shows.map((s) => s.slug).toSorted()).toEqual(SEEDED_SHOWS.map((s) => s.slug).toSorted());
  for (const { slug } of shows) {
    const found = await getShow(db, slug, FUTURE);
    for (const p of found!.performances) {
      expect(p.seats).toBe(40);
      expect(p.seatsLeft).toBeLessThan(40);
      const [sold] = await db.select({ tickets: sql<number>`count(*)`.mapWith(Number) }).from(ticket).where(eq(ticket.performanceId, p.id));
      expect(sold!.tickets).toBe(40 - p.seatsLeft);
    }
  }
});

test("an unknown show is null", async () => {
  expect(await getShow(db, "no-such-show")).toBeNull();
});

test("sweeping a staff guest deletes their show and everything sold for it", async () => {
  const guest = randomUUID();
  await db.insert(user).values({ id: guest, name: "Guest staff", email: `${guest}@test.invalid`, isAnonymous: true, role: "staff", createdAt: new Date(Date.now() - 25 * 3_600_000) });
  const [created] = await db.insert(show).values({ slug: `test-${guest}`, title: "Test", company: "Test", venue: "Test", blurb: "Test", createdBy: guest }).returning({ id: show.id });
  const [performanceId] = await schedulePerformances(db, { title: "Test", showId: created!.id }, [FUTURE], seatLabels(4));
  const held = await hold(db, { performanceId: performanceId!, buyerId: "ana", labels: ["A01"], holdMs: 60_000 });
  expect(held.ok && (await checkout(db, held.reservationId)).ok).toBe(true);

  await sweepGuests(db);
  expect(await db.$count(show, eq(show.id, created!.id))).toBe(0);
  expect(await db.$count(performance, eq(performance.id, performanceId!))).toBe(0);
  expect(await db.$count(seat, eq(seat.performanceId, performanceId!))).toBe(0);
  expect(await db.$count(reservation, eq(reservation.performanceId, performanceId!))).toBe(0);
  expect(await db.$count(ticket, inArray(ticket.performanceId, [performanceId!]))).toBe(0);
});
