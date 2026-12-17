import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { Db } from "../src/booking/db.ts";
import { runDemo } from "../src/booking/demo.ts";
import { open } from "../src/booking/migrate.ts";
import { performance } from "../src/booking/schema.ts";
import { checkout, hold } from "../src/booking/seats.ts";
import type { Snapshot } from "../src/lib/snapshot.ts";

let db: Db;
let close: () => Promise<void>;
let before: number;

const performances = () => db.$count(performance);

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(() => close());
beforeEach(async () => {
  before = await performances();
});

test("a finished rush reports a full house and leaves nothing behind", async () => {
  const frames: Snapshot[] = [];
  await runDemo(db, { hold, checkout }, { signal: new AbortController().signal, onFrame: (frame) => frames.push(frame) });
  expect(frames.length).toBeGreaterThan(5);
  expect(frames.filter((frame) => frame.done)).toEqual([frames.at(-1)]);
  expect(frames.at(-1)!.seats.every((seat) => seat.state === "sold" && seat.owners === 1)).toBe(true);
  expect(await performances()).toBe(before);
});

test("a rush whose visitor leaves never reports done and leaves nothing behind", async () => {
  const leave = new AbortController();
  const frames: Snapshot[] = [];
  const running = runDemo(db, { hold, checkout }, { signal: leave.signal, onFrame: (frame) => frames.push(frame) });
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
    await expect(runDemo(db, { hold, checkout: flaky }, { signal: new AbortController().signal, onFrame: () => {} })).rejects.toThrow("connection lost");
    // Anything still being written would land after the cleanup.
    await sleep(200);
    expect(await performances()).toBe(before);
  }
});

test("a visitor whose connection breaks leaves nothing behind", async () => {
  const onFrame = () => {
    throw new Error("stream closed");
  };
  await expect(runDemo(db, { hold, checkout }, { signal: new AbortController().signal, onFrame })).rejects.toThrow("stream closed");
  expect(await performances()).toBe(before);
});
