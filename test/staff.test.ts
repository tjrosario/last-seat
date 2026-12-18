import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { user } from "../src/auth/schema.ts";
import type { Db } from "../src/booking/db.ts";
import { open } from "../src/booking/migrate.ts";
import { getPerformance } from "../src/booking/reservations.ts";
import { checkout, hold } from "../src/booking/seats.ts";
import { getShow, listShows } from "../src/booking/shows.ts";
import { addPerformance, createShow, STAFF_LIMITS, staffShows } from "../src/booking/staff.ts";
import { atVenue, fromVenueInput } from "../src/lib/when.ts";

let db: Db;
let close: () => Promise<void>;
const made: string[] = [];
const SHOW = { title: "The Music Man", company: "Westfield Drama", venue: "Westfield Auditorium", blurb: "Seventy-six trombones." };
const OPENING = atVenue(2033, 4, 8, 19);

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(async () => {
  // Deleting the guests deletes their shows and everything under them.
  await db.delete(user).where(inArray(user.id, made));
  await close();
});

async function guest() {
  const id = randomUUID();
  made.push(id);
  await db.insert(user).values({ id, name: "Guest staff", email: `${id}@test.invalid`, isAnonymous: true, role: "staff" });
  return id;
}

async function newShow(owner: string) {
  const created = await createShow(db, owner, SHOW);
  if (!created.ok) throw new Error(created.reason);
  return created.slug;
}

test("a guest's show is only visible to that guest", async () => {
  const [owner, other] = [await guest(), await guest()];
  const slug = await newShow(owner);
  expect(slug).toMatch(/^the-music-man-[0-9a-f]{6}$/);
  expect(await addPerformance(db, owner, slug, OPENING)).toEqual({ ok: true });
  const performanceId = (await getShow(db, slug, { viewerId: owner }))!.performances[0]!.id;

  expect(await getShow(db, slug, { viewerId: other })).toBeNull();
  expect(await getShow(db, slug)).toBeNull();
  expect(await getPerformance(db, performanceId, { viewerId: other })).toBeNull();
  expect((await getPerformance(db, performanceId, { viewerId: owner }))?.show.title).toBe("The Music Man");
  expect((await listShows(db, { viewerId: owner })).map((s) => s.slug)).toContain(slug);
  expect((await listShows(db, { viewerId: other })).map((s) => s.slug)).not.toContain(slug);
});

test("only the owner can add performances, never in the past or twice at the same time", async () => {
  const [owner, other] = [await guest(), await guest()];
  const slug = await newShow(owner);
  expect(await addPerformance(db, other, slug, OPENING)).toEqual({ ok: false, reason: "not-found" });
  expect(await addPerformance(db, owner, "no-such-show", OPENING)).toEqual({ ok: false, reason: "not-found" });
  expect(await addPerformance(db, owner, slug, new Date(Date.now() - 60_000))).toEqual({ ok: false, reason: "past" });
  expect(await addPerformance(db, owner, slug, OPENING)).toEqual({ ok: true });
  expect(await addPerformance(db, owner, slug, OPENING)).toEqual({ ok: false, reason: "taken" });
});

test("a guest can't go past the show and performance limits, even with requests at once", async () => {
  const owner = await guest();
  const tries = await Promise.all(Array.from({ length: STAFF_LIMITS.shows + 3 }, () => createShow(db, owner, SHOW)));
  expect(tries.filter((t) => t.ok)).toHaveLength(STAFF_LIMITS.shows);
  expect(tries.filter((t) => !t.ok).every((t) => !t.ok && t.reason === "limit")).toBe(true);

  const first = tries.find((t) => t.ok);
  if (!first?.ok) throw new Error("no show was created");
  const slug = first.slug;
  const adds = await Promise.all(
    Array.from({ length: STAFF_LIMITS.performancesPerShow + 8 }, (_, i) => addPerformance(db, owner, slug, atVenue(2033, 5, 1 + i, 19))),
  );
  expect(adds.filter((a) => a.ok)).toHaveLength(STAFF_LIMITS.performancesPerShow);
  expect(adds.filter((a) => !a.ok).every((a) => !a.ok && a.reason === "limit")).toBe(true);
});

test("the dashboard counts sold, held and free seats per performance", async () => {
  const owner = await guest();
  const slug = await newShow(owner);
  await addPerformance(db, owner, slug, OPENING);
  const performanceId = (await staffShows(db, owner))[0]!.performances[0]!.id;

  const paid = await hold(db, { performanceId, buyerId: randomUUID(), labels: ["A01", "A02"], holdMs: 60_000 });
  if (!paid.ok) throw new Error(paid.reason);
  await checkout(db, paid.reservationId);
  await hold(db, { performanceId, buyerId: randomUUID(), labels: ["B01"], holdMs: 60_000 });

  const [found] = await staffShows(db, owner);
  expect(found).toMatchObject({ slug, sold: 2, performances: [{ seats: 40, sold: 2, held: 1, free: 37 }] });
  expect(await staffShows(db, randomUUID())).toEqual([]);
});

test("the date input is read as venue time, and impossible dates are refused", () => {
  expect(fromVenueInput("2033-01-07T19:00")?.toISOString()).toBe("2033-01-08T00:00:00.000Z");
  expect(fromVenueInput("2033-07-08T19:00")?.toISOString()).toBe("2033-07-08T23:00:00.000Z");
  expect(fromVenueInput("2033-02-30T19:00")).toBeNull();
  expect(fromVenueInput("2033-01-07T10:75")).toBeNull();
  // 2:30 AM doesn't happen on the morning the clocks spring forward.
  expect(fromVenueInput("2033-03-13T02:30")).toBeNull();
  expect(fromVenueInput("2033-11-06T01:30")).not.toBeNull();
  expect(fromVenueInput("tomorrow")).toBeNull();
});
