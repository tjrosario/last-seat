import { setTimeout as sleep } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Db, open } from "../src/db.ts";
import { rush, seatLabels } from "../src/rush.ts";
import { ticket } from "../src/schema.ts";
import { checkout, createPerformance, hold, release, seatMap } from "../src/seats.ts";
import { naive } from "./naive.ts";

let db: Db;
let close: () => Promise<void>;
let performanceId: string;

const MINUTE = 60_000;
const take = (buyerId: string, labels: string[], holdMs = MINUTE) => hold(db, { performanceId, buyerId, labels, holdMs });
const held = async (buyerId: string, labels: string[], holdMs = MINUTE) => {
  const result = await take(buyerId, labels, holdMs);
  if (!result.ok) throw new Error(`hold refused: ${result.reason}`);
  return result.reservationId;
};
const states = async () => Object.fromEntries((await seatMap(db, performanceId)).map((s) => [s.label, s.state]));
const tickets = () => db.select().from(ticket).where(eq(ticket.performanceId, performanceId));
const fresh = async (seats = 10) => (performanceId = await createPerformance(db, "Test", seatLabels(seats)));

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(() => close());

describe("rush", () => {
  test("200 buyers and 40 seats: every seat is sold exactly once, 10 times in a row", async () => {
    for (let round = 0; round < 10; round++) {
      const result = await rush(db, { hold, checkout });
      performanceId = result.performanceId;
      expect(result.soldTwice).toEqual([]);
      expect(result.sold).toBe(40);
      expect(result.told.size).toBe(40);
      expect(await tickets()).toHaveLength(40);
      expect(result.bought + result.abandoned + result.missed).toBe(200);
    }
  });

  test("the same rush catches a booking system that checks, then books", async () => {
    const result = await rush(db, naive());
    expect(result.soldTwice.length).toBeGreaterThan(0);
  });
});

describe("hold", () => {
  test("takes every requested seat or none", async () => {
    await fresh();
    await held("ana", ["A02"]);
    expect(await take("ben", ["A01", "A02", "A03"])).toEqual({ ok: false, reason: "taken" });
    expect(await states()).toMatchObject({ A01: "free", A02: "held", A03: "free" });
  });

  test("overlapping requests in opposite order have at most one winner and never deadlock", async () => {
    await fresh();
    for (let i = 0; i < 50; i++) {
      const results = await Promise.all([take(`a${i}`, ["A01", "A02", "A03"]), take(`b${i}`, ["A03", "A02", "A01"])]);
      const winners = results.filter((r) => r.ok);
      expect(winners.length).toBeLessThanOrEqual(1);
      for (const winner of winners) await release(db, winner.reservationId);
    }
  });

  test("an expired hold can be taken, and its first owner can't pay", async () => {
    await fresh();
    const late = await held("ana", ["A01", "A02"], 20);
    await sleep(40);
    const next = await held("ben", ["A01"]);
    expect(await checkout(db, late)).toEqual({ ok: false, reason: "expired" });
    expect(await checkout(db, next)).toEqual({ ok: true, seats: ["A01"] });
    expect(await states()).toMatchObject({ A01: "sold", A02: "free" });
  });

  test("several tabs can't add up to more than the seat limit", async () => {
    await fresh(20);
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => take("ana", [seatLabels(20)[i * 2]!, seatLabels(20)[i * 2 + 1]!])));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
  });

  test("refuses no seats, too many seats and seats that don't exist", async () => {
    await fresh();
    expect(await take("ana", [])).toEqual({ ok: false, reason: "invalid" });
    expect(await take("ana", seatLabels(7))).toEqual({ ok: false, reason: "limit" });
    expect(await take("ana", ["Z99"])).toEqual({ ok: false, reason: "unknown-seat" });
  });
});

describe("checkout", () => {
  test("paying while the hold runs out leaves exactly one owner", async () => {
    let paidInTime = 0;
    for (let i = 0; i < 60; i++) {
      await fresh(2);
      const first = await held("ana", ["A01", "A02"], 40);
      await sleep(i);
      const [paid, stolen] = await Promise.all([checkout(db, first), take("ben", ["A01", "A02"])]);
      expect(paid.ok && stolen.ok).toBe(false);
      expect(await tickets()).toHaveLength(paid.ok ? 2 : 0);
      if (paid.ok) paidInTime++;
    }
    expect(paidInTime).toBeGreaterThan(0);
    expect(paidInTime).toBeLessThan(60);
  });

  test("a crowd wanting a held seat doesn't stop its owner from paying", async () => {
    await fresh();
    const owner = await held("ana", ["A01"], 1_000);
    let open = true;
    const crowd = Array.from({ length: 150 }, async (_, i) => {
      while (open) await take(`b${i}`, ["A01"]);
    });
    await sleep(100);
    const paid = await checkout(db, owner);
    open = false;
    await Promise.all(crowd);
    expect(paid).toEqual({ ok: true, seats: ["A01"] });
  });

  test("a double click buys once", async () => {
    await fresh();
    const id = await held("ana", ["A02", "A01"]);
    const results = await Promise.all([checkout(db, id), checkout(db, id), checkout(db, id)]);
    for (const result of results) expect(result).toEqual({ ok: true, seats: ["A01", "A02"] });
    expect(await tickets()).toHaveLength(2);
  });

  test("the database refuses a second ticket for a seat", async () => {
    await fresh();
    const id = await held("ana", ["A01"]);
    await checkout(db, id);
    await expect(db.insert(ticket).values({ performanceId, seatLabel: "A01", reservationId: id })).rejects.toThrow();
  });
});

test("release frees a hold, but not a sold seat", async () => {
  await fresh();
  const dropped = await held("ana", ["A01"]);
  expect(await release(db, dropped)).toEqual({ ok: true });
  expect(await states()).toMatchObject({ A01: "free" });
  expect(await checkout(db, dropped)).toEqual({ ok: false, reason: "expired" });
  const kept = await held("ben", ["A01"]);
  await checkout(db, kept);
  expect(await release(db, kept)).toEqual({ ok: false, reason: "confirmed" });
});
