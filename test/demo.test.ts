import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { Db } from "../src/booking/db.ts";
import { openDemo, runDemo } from "../src/booking/demo.ts";
import { open } from "../src/booking/migrate.ts";
import { performance } from "../src/booking/schema.ts";
import { checkout, claimDemo, createPerformance, deletePerformance, hold } from "../src/booking/seats.ts";
import { seatLabels } from "../src/booking/labels.ts";
import { eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Snapshot } from "../src/lib/snapshot.ts";

let db: Db;
let close: () => Promise<void>;
let before: number;

// Expired demos are left out of both counts: the next claim deletes them.
const live = gt(performance.expiresAt, sql`clock_timestamp()`);
const performances = () => db.$count(performance, or(isNull(performance.expiresAt), live));
const demos = () => db.$count(performance, live);
const TTL = { ttlMs: 500 };
const expire = () => sleep(700);

type Run = Omit<Parameters<typeof runDemo>[2], "performanceId">;
const demo = async (booking: Parameters<typeof runDemo>[1], run: Run) => {
  const performanceId = await openDemo(db, (await demos()) + 1);
  if (!performanceId) throw new Error("no place for a test rush");
  return runDemo(db, booking, { ...run, performanceId });
};

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(() => close());
beforeEach(async () => {
  before = await performances();
});

test("a finished rush reports a full house and leaves nothing behind", async () => {
  const frames: Snapshot[] = [];
  await demo({ hold, checkout }, { signal: new AbortController().signal, onFrame: (frame) => frames.push(frame) });
  expect(frames.length).toBeGreaterThan(5);
  expect(frames.filter((frame) => frame.done)).toEqual([frames.at(-1)]);
  expect(frames.at(-1)!.seats.every((seat) => seat.state === "sold" && seat.owners === 1)).toBe(true);
  expect(await performances()).toBe(before);
});

test("a rush whose visitor leaves never reports done and leaves nothing behind", async () => {
  const leave = new AbortController();
  const frames: Snapshot[] = [];
  const running = demo({ hold, checkout }, { signal: leave.signal, onFrame: (frame) => frames.push(frame) });
  await sleep(800);
  leave.abort();
  await running;
  expect(frames.some((frame) => frame.done)).toBe(false);
  expect(await performances()).toBe(before);
});

test("a rush that fails part way leaves nothing behind", async () => {
  for (let i = 0; i < 5; i++) {
    let payments = 0;
    const flaky: typeof checkout = (...args) => (++payments === 5 ? Promise.reject(new Error("connection lost")) : checkout(...args));
    await expect(demo({ hold, checkout: flaky }, { signal: new AbortController().signal, onFrame: () => {} })).rejects.toThrow("connection lost");
    // Anything still being written would land after the cleanup.
    await sleep(200);
    expect(await performances()).toBe(before);
  }
});

test("a visitor whose connection breaks leaves nothing behind", async () => {
  const onFrame = () => {
    throw new Error("stream closed");
  };
  await expect(demo({ hold, checkout }, { signal: new AbortController().signal, onFrame })).rejects.toThrow("stream closed");
  expect(await performances()).toBe(before);
});

test("only as many rushes start as there are places, however many ask at once", async () => {
  const limit = (await demos()) + 3;
  const claims = await Promise.all(Array.from({ length: 12 }, () => openDemo(db, limit)));
  const started = claims.filter((id) => id !== null);
  try {
    expect(started).toHaveLength(3);
    expect(await openDemo(db, limit)).toBeNull();
    await deletePerformance(db, started.pop()!);
    const next = await openDemo(db, limit);
    if (next) started.push(next);
    expect(next).not.toBeNull();
  } finally {
    for (const id of started) await deletePerformance(db, id);
  }
  expect(await demos()).toBe(limit - 3);
});

test("a rush that was killed is cleared when the next one starts", async () => {
  const options = { limit: (await demos()) + 1, ...TTL };
  const killed = (await claimDemo(db, seatLabels(4), options))!;
  const held = await hold(db, { performanceId: killed, buyerId: "ana", labels: ["A01", "A02"], holdMs: 60_000 });
  expect((await checkout(db, held.ok ? held.reservationId : "")).ok).toBe(true);
  expect(await claimDemo(db, seatLabels(4), options)).toBeNull();

  await expire();
  const next = await claimDemo(db, seatLabels(4), options);
  expect(next).not.toBeNull();
  await deletePerformance(db, next!);
  expect(await db.$count(performance, eq(performance.id, killed))).toBe(0);
});

test("clearing killed rushes leaves other performances alone", async () => {
  const kept = await createPerformance(db, "Spring play", seatLabels(4));
  const killed = await claimDemo(db, seatLabels(4), { limit: (await demos()) + 1, ...TTL });
  await expire();
  const next = await claimDemo(db, seatLabels(4), { limit: (await demos()) + 1, ...TTL });
  await deletePerformance(db, next!);
  expect(await db.$count(performance, eq(performance.id, killed!))).toBe(0);
  expect(await db.$count(performance, eq(performance.id, kept))).toBe(1);
  await deletePerformance(db, kept);
});
