import { setTimeout as sleep } from "node:timers/promises";
import type { Snapshot } from "../lib/snapshot.ts";
import type { Db } from "./db.ts";
import { type Booking, type Progress, rush } from "./rush.ts";
import { deletePerformance, seatMap } from "./seats.ts";

const FRAME_MS = 120;
const PACE = { arriveMs: 1_500, payMs: 1_500, holdMs: 2_500 };

/** Runs a rush slowly enough to watch, reports the seat map as it changes, then deletes everything it created. */
export async function runDemo(db: Db, booking: Booking, { signal, onFrame }: { signal: AbortSignal; onFrame: (frame: Snapshot) => void }) {
  const stop = new AbortController();
  const active = AbortSignal.any([signal, stop.signal]);
  const started = Date.now();
  let progress: Progress | undefined;
  let over = false;

  const report = async (done: boolean) => {
    if (!progress || active.aborted) return;
    const { performanceId, told, bought, abandoned, missed, lostRaces } = progress;
    const seats = (await seatMap(db, performanceId)).map((s) => ({ ...s, owners: told.get(s.label)?.length ?? 0 }));
    if (!active.aborted) onFrame({ seats, bought, abandoned, missed, lostRaces, ms: Date.now() - started, done });
  };

  const running = rush(db, booking, { ...PACE, signal: active, onStart: (p) => (progress = p) }).finally(() => (over = true));
  // Reported by the await below; this only stops an early failure from counting as unhandled.
  running.catch(() => {});
  try {
    while (!over && !active.aborted) {
      await report(false);
      await sleep(FRAME_MS);
    }
    await running;
    await report(true);
  } finally {
    stop.abort();
    // Buyers still at work would add rows behind the cleanup.
    await running.catch(() => {});
    if (progress) await deletePerformance(db, progress.performanceId);
  }
}
