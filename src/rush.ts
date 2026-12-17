import { setTimeout as sleep } from "node:timers/promises";
import type { Db } from "./db.ts";
import { type CheckoutResult, createPerformance, type HoldResult, type SeatState, seatMap } from "./seats.ts";

export type Booking = {
  hold(db: Db, request: { performanceId: string; buyerId: string; labels: string[]; holdMs: number }): Promise<HoldResult>;
  checkout(db: Db, reservationId: string): Promise<CheckoutResult>;
};

const HOLD_MS = 400;
const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** Rows of ten: A01 to A10, B01 to B10 and so on. */
export const seatLabels = (total: number) =>
  Array.from({ length: total }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / 10))}${String((i % 10) + 1).padStart(2, "0")}`);

/** Sends every buyer at once. Counts what buyers were told, not what the database says. */
export async function rush(db: Db, booking: Booking, { buyers = 200, seats = 40, abandonRate = 0.2 } = {}) {
  const performanceId = await createPerformance(db, "Rush", seatLabels(seats));
  const told = new Map<string, string[]>();
  const tally = { bought: 0, abandoned: 0, missed: 0, lostRaces: 0 };
  const started = Date.now();

  const buy = async (buyerId: string) => {
    for (;;) {
      const map = await seatMap(db, performanceId);
      if (map.every((s) => s.state === "sold")) return void tally.missed++;
      const free = map.filter((s) => s.state === "free");
      if (free.length === 0) {
        await sleep(between(10, 50));
        continue;
      }
      const start = between(0, free.length - 1);
      const labels = free.slice(start, start + between(1, 3)).map((s) => s.label);
      const held = await booking.hold(db, { performanceId, buyerId, labels, holdMs: HOLD_MS });
      if (!held.ok) {
        tally.lostRaces++;
        continue;
      }
      if (Math.random() < abandonRate) return void tally.abandoned++;
      await sleep(between(0, 20));
      const paid = await booking.checkout(db, held.reservationId);
      if (!paid.ok) continue;
      for (const label of paid.seats) told.set(label, [...(told.get(label) ?? []), buyerId]);
      return void tally.bought++;
    }
  };

  await Promise.all(Array.from({ length: buyers }, (_, i) => buy(`buyer-${i}`)));
  const map: SeatState[] = await seatMap(db, performanceId);
  return {
    performanceId,
    map,
    told,
    ...tally,
    ms: Date.now() - started,
    sold: map.filter((s) => s.state === "sold").length,
    soldTwice: [...told].filter(([, owners]) => owners.length > 1).map(([label]) => label),
  };
}
