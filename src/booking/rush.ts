import { setTimeout as sleep } from "node:timers/promises";
import type { Db } from "./db.ts";
import { seatLabels } from "./labels.ts";
import { type CheckoutResult, createPerformance, type HoldResult, seatMap } from "./seats.ts";

export type Booking = {
  hold(db: Db, request: { performanceId: string; buyerId: string; labels: string[]; holdMs: number }): Promise<HoldResult>;
  checkout(db: Db, reservationId: string): Promise<CheckoutResult>;
};

export type Progress = {
  performanceId: string;
  /** Who was told they own each seat. More than one name means it was sold twice. */
  told: Map<string, string[]>;
  bought: number;
  abandoned: number;
  missed: number;
  lostRaces: number;
};

type Options = {
  buyers?: number;
  seats?: number;
  abandonRate?: number;
  /** Buyers arrive at random moments within this time. */
  arriveMs?: number;
  /** The longest a buyer takes to pay. */
  payMs?: number;
  holdMs?: number;
  /** Runs against this performance instead of creating one. */
  performanceId?: string;
  signal?: AbortSignal;
  onStart?: (progress: Progress) => void;
};

const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

export const soldTwice = ({ told }: Progress) => [...told].filter(([, owners]) => owners.length > 1).map(([label]) => label);

/** Sends a crowd of buyers. Counts what buyers were told, not what the database says. */
export async function rush(db: Db, booking: Booking, options: Options = {}) {
  const { buyers = 200, seats = 40, abandonRate = 0.2, arriveMs = 0, payMs = 20, holdMs = 400, signal, onStart } = options;
  const performanceId = options.performanceId ?? (await createPerformance(db, "Rush", seatLabels(seats)));
  const progress: Progress = { performanceId, told: new Map(), bought: 0, abandoned: 0, missed: 0, lostRaces: 0 };
  const { told } = progress;
  const started = Date.now();
  const failed = new AbortController();
  const active = AbortSignal.any(signal ? [signal, failed.signal] : [failed.signal]);
  onStart?.(progress);

  /** Ends early when the visitor leaves or another buyer fails. */
  const pause = (ms: number) => sleep(ms, undefined, { signal: active }).catch(() => {});

  const buy = async (buyerId: string) => {
    await pause(between(0, arriveMs));
    while (!active.aborted) {
      const map = await seatMap(db, performanceId);
      if (map.every((s) => s.state === "sold")) return void progress.missed++;
      const free = map.filter((s) => s.state === "free");
      if (free.length === 0) {
        await pause(between(10, 50 + payMs / 4));
        continue;
      }
      const start = between(0, free.length - 1);
      const labels = free.slice(start, start + between(1, 3)).map((s) => s.label);
      const held = await booking.hold(db, { performanceId, buyerId, labels, holdMs });
      if (!held.ok) {
        progress.lostRaces++;
        await pause(between(0, payMs / 4));
        continue;
      }
      if (Math.random() < abandonRate) return void progress.abandoned++;
      await pause(between(0, payMs));
      const paid = await booking.checkout(db, held.reservationId);
      if (!paid.ok) continue;
      for (const label of paid.seats) told.set(label, [...(told.get(label) ?? []), buyerId]);
      return void progress.bought++;
    }
  };

  // Waits for every buyer, even after a failure, so nothing is still writing when this returns.
  const results = await Promise.allSettled(
    Array.from({ length: buyers }, (_, i) =>
      buy(`buyer-${i}`).catch((error) => {
        failed.abort();
        throw error;
      }),
    ),
  );
  const failure = results.find((result) => result.status === "rejected");
  if (failure) throw failure.reason;

  const map = await seatMap(db, performanceId);
  return {
    ...progress,
    map,
    ms: Date.now() - started,
    sold: map.filter((s) => s.state === "sold").length,
    soldTwice: soldTwice(progress),
  };
}
