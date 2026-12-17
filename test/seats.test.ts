import { setTimeout as sleep } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Db } from "../src/booking/db.ts";
import { open } from "../src/booking/migrate.ts";
import { seatLabels } from "../src/booking/labels.ts";
import { rush } from "../src/booking/rush.ts";
import { reservation, ticket } from "../src/booking/schema.ts";
import { checkout, createPerformance, hold, lockBuyer, release, seatMap } from "../src/booking/seats.ts";
import { naive } from "../src/booking/naive.ts";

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
  test("200 buyers and 40 seats: every seat is sold exactly once, 3 times in a row", async () => {
    for (let round = 0; round < 3; round++) {
      const result = await rush(db, { hold, checkout });
      performanceId = result.performanceId;
      expect(result.soldTwice).toEqual([]);
      expect(result.sold).toBe(40);
      expect(result.told.size).toBe(40);
      expect(await tickets()).toHaveLength(40);
    }
  });

  test("the same rush catches a booking system that checks, then books", async () => {
    const result = await rush(db, naive());
    expect(result.soldTwice.length).toBeGreaterThan(0);
  });
});

test("a rush stops when its visitor leaves", async () => {
  const leave = new AbortController();
  const running = rush(db, { hold, checkout }, { arriveMs: 5_000, signal: leave.signal });
  await sleep(200);
  leave.abort();
  const result = await running;
  expect(result.sold).toBeLessThan(40);
  expect(result.ms).toBeLessThan(3_000);
});

describe("hold", () => {
  test("takes every requested seat or none", async () => {
    await fresh();
    await held("ana", ["A02"]);
    expect(await take("ben", ["A01", "A02", "A03"])).toEqual({ ok: false, reason: "taken" });
    expect(await states()).toMatchObject({ A01: "free", A02: "held", A03: "free" });
  });

  test("overlapping requests in opposite order never both win or deadlock", async () => {
    await fresh();
    let won = 0;
    for (let i = 0; i < 50; i++) {
      const results = await Promise.all([take(`a${i}`, ["A01", "A02", "A03"]), take(`b${i}`, ["A03", "A02", "A01"])]);
      const winners = results.filter((r) => r.ok);
      expect(winners.length).toBeLessThanOrEqual(1);
      won += winners.length;
      for (const winner of winners) await release(db, winner.reservationId);
    }
    expect(won).toBeGreaterThan(0);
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

  test("the limit counts seats already bought", async () => {
    await fresh();
    await checkout(db, await held("ana", seatLabels(6)));
    expect(await take("ana", ["A07"])).toEqual({ ok: false, reason: "limit" });
  });

  test("the limit holds however the performance ID is written", async () => {
    for (let i = 0; i < 10; i++) {
      await fresh(20);
      const spellings = [performanceId, performanceId.toUpperCase(), performanceId.replaceAll("-", "")];
      const results = await Promise.all(
        spellings.map((id, n) => hold(db, { performanceId: id, buyerId: "ana", labels: seatLabels(18).slice(n * 6, n * 6 + 6), holdMs: MINUTE })),
      );
      expect(results.filter((r) => r.ok)).toHaveLength(1);
    }
  });

  test("the limit counts seats whose payment is still going through", async () => {
    await fresh();
    const first = await held("ana", seatLabels(6), 300);
    const { paying, extra } = await db.transaction(async (tx) => {
      await tx.execute(sql`lock table ticket in share mode`);
      const paying = checkout(db, first);
      await sleep(400);
      const extra = take("ana", ["A07"]);
      await sleep(100);
      return { paying: [paying], extra: [extra] };
    });
    expect((await paying[0]!).ok).toBe(true);
    expect(await extra[0]!).toEqual({ ok: false, reason: "limit" });
  });

  test("the clock starts when the seats are held, not when the request began to wait", async () => {
    await fresh();
    const waiting = await db.transaction(async (tx) => {
      await lockBuyer(tx, performanceId, "ana");
      const request = take("ana", ["A01"], 250);
      await sleep(300);
      return [request];
    });
    expect((await waiting[0]!).ok).toBe(true);
    expect(await states()).toMatchObject({ A01: "held" });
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

  test("a payment that waits past the end of its hold is refused", async () => {
    await fresh();
    const id = await held("ana", ["A01"], 200);
    const waiting = await db.transaction(async (tx) => {
      await tx.select().from(reservation).where(eq(reservation.id, id)).for("update");
      const paying = checkout(db, id);
      await sleep(300);
      return [paying];
    });
    expect(await waiting[0]!).toEqual({ ok: false, reason: "expired" });
    expect(await tickets()).toHaveLength(0);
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
