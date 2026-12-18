import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Db } from "../src/booking/db.ts";
import { seatLabels } from "../src/booking/labels.ts";
import { open } from "../src/booking/migrate.ts";
import { sweepGuests } from "../src/auth/guests.ts";
import { user } from "../src/auth/schema.ts";
import { formatPrice } from "../src/booking/price.ts";
import { getPerformance, getReservation, liveHold, myTickets, ownedReservation } from "../src/booking/reservations.ts";
import { seat, show } from "../src/booking/schema.ts";
import { checkout, createPerformance, deletePerformance, hold, release, schedulePerformances } from "../src/booking/seats.ts";

let db: Db;
let close: () => Promise<void>;
let showId: string;
let performanceId: string;
const LATER = new Date("2032-06-04T23:00:00Z");

beforeAll(async () => {
  ({ db, close } = await open());
  const slug = `test-${randomUUID()}`;
  [{ id: showId }] = (await db
    .insert(show)
    .values({ slug, title: "Test Show", company: "Test Co", venue: "Test Hall", blurb: "Test" })
    .returning({ id: show.id })) as [{ id: string }];
  [performanceId] = (await schedulePerformances(db, { title: "Test Show", showId }, [LATER], seatLabels(12))) as [string];
});
afterAll(async () => {
  await db.delete(show).where(eq(show.id, showId));
  await close();
});

const buyer = () => randomUUID();

test("a performance is only found while it's still to come, and never for a demo rush", async () => {
  expect((await getPerformance(db, performanceId))?.show.title).toBe("Test Show");
  expect(await getPerformance(db, performanceId, { now: new Date(LATER.getTime() + 1) })).toBeNull();
  const rush = await createPerformance(db, "Rush", seatLabels(2));
  expect(await getPerformance(db, rush)).toBeNull();
  await deletePerformance(db, rush);
});

test("a fresh hold is live with time left, and the buyer's live hold finds it", async () => {
  const me = buyer();
  const held = await hold(db, { performanceId, buyerId: me, labels: ["A02", "A01"], holdMs: 60_000 });
  if (!held.ok) throw new Error(held.reason);
  const found = (await getReservation(db, held.reservationId))!;
  expect(found).toMatchObject({ buyerId: me, status: "held", seats: ["A01", "A02"], live: true, show: { title: "Test Show" } });
  expect(found.msLeft).toBeGreaterThan(55_000);
  expect(found.msLeft).toBeLessThanOrEqual(60_000);
  expect((await liveHold(db, performanceId, me))?.id).toBe(held.reservationId);
  expect(await liveHold(db, performanceId, buyer())).toBeNull();
  await release(db, held.reservationId);
});

test("a hold that ran out, or was given back, is not live", async () => {
  const me = buyer();
  const short = await hold(db, { performanceId, buyerId: me, labels: ["A03"], holdMs: 1 });
  if (!short.ok) throw new Error(short.reason);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(await getReservation(db, short.reservationId)).toMatchObject({ live: false, msLeft: 0 });
  expect(await liveHold(db, performanceId, me)).toBeNull();

  const back = await hold(db, { performanceId, buyerId: me, labels: ["A04"], holdMs: 60_000 });
  if (!back.ok) throw new Error(back.reason);
  await release(db, back.reservationId);
  expect(await getReservation(db, back.reservationId)).toMatchObject({ status: "released", live: false });
});

test("an expired hold whose seat someone else took is not live, even for a moment", async () => {
  const [first, second] = [buyer(), buyer()];
  const lapsed = await hold(db, { performanceId, buyerId: first, labels: ["A05", "A06"], holdMs: 1 });
  if (!lapsed.ok) throw new Error(lapsed.reason);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const taken = await hold(db, { performanceId, buyerId: second, labels: ["A05", "A06"], holdMs: 60_000 });
  expect(taken.ok).toBe(true);
  expect(await getReservation(db, lapsed.reservationId)).toMatchObject({ live: false, seats: [], msLeft: 0 });
});

test("paid bookings show up in my tickets, soonest first, and nobody else's", async () => {
  const me = buyer();
  const held = await hold(db, { performanceId, buyerId: me, labels: ["A08", "A07"], holdMs: 60_000 });
  if (!held.ok) throw new Error(held.reason);
  expect(await myTickets(db, me)).toEqual([]);
  await checkout(db, held.reservationId);
  expect(await myTickets(db, me)).toEqual([
    { reservationId: held.reservationId, startsAt: LATER, seats: ["A07", "A08"], show: expect.objectContaining({ title: "Test Show" }) },
  ]);
  expect(await myTickets(db, buyer())).toEqual([]);
});

test("only the buyer gets their reservation back, and a made-up id gets nothing", async () => {
  const me = buyer();
  const held = await hold(db, { performanceId, buyerId: me, labels: ["A09"], holdMs: 60_000 });
  if (!held.ok) throw new Error(held.reason);
  expect((await ownedReservation(db, held.reservationId, me))?.id).toBe(held.reservationId);
  expect(await ownedReservation(db, held.reservationId, buyer())).toBeNull();
  expect(await ownedReservation(db, "not-a-uuid", me)).toBeNull();
  await release(db, held.reservationId);
});

test("sweeping a day-old guest puts their paid and held seats back on sale", async () => {
  const guest = buyer();
  await db
    .insert(user)
    .values({ id: guest, name: "Guest parent", email: `${guest}@test.invalid`, isAnonymous: true, createdAt: new Date(Date.now() - 25 * 3_600_000) });
  const paid = await hold(db, { performanceId, buyerId: guest, labels: ["A10"], holdMs: 60_000 });
  if (!paid.ok) throw new Error(paid.reason);
  await checkout(db, paid.reservationId);
  const held = await hold(db, { performanceId, buyerId: guest, labels: ["B01"], holdMs: 60_000 });
  expect(held.ok).toBe(true);

  await sweepGuests(db);
  expect(await myTickets(db, guest)).toEqual([]);
  const freed = and(eq(seat.performanceId, performanceId), inArray(seat.label, ["A10", "B01"]), isNull(seat.reservationId));
  expect(await db.$count(seat, freed)).toBe(2);
});

test("prices are per seat, in dollars", () => {
  expect(formatPrice(2)).toBe("$24.00");
});
