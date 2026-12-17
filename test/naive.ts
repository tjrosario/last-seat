import { and, eq, inArray } from "drizzle-orm";
import type { Booking } from "../src/rush.ts";
import { reservation, seat } from "../src/schema.ts";
import { seatMap } from "../src/seats.ts";

/** The usual bug: check that the seats are free, then book them, with nothing in between to stop another buyer. */
export function naive(): Booking {
  const holds = new Map<string, { performanceId: string; labels: string[] }>();
  const seats = (performanceId: string, labels: string[]) => and(eq(seat.performanceId, performanceId), inArray(seat.label, labels));
  return {
    async hold(db, { performanceId, buyerId, labels, holdMs }) {
      const map = await seatMap(db, performanceId);
      if (map.some((s) => labels.includes(s.label) && s.state !== "free")) return { ok: false, reason: "taken" };
      const [created] = await db.insert(reservation).values({ performanceId, buyerId, seatCount: labels.length }).returning();
      await db.update(seat).set({ reservationId: created!.id, heldUntil: new Date(Date.now() + holdMs) }).where(seats(performanceId, labels));
      holds.set(created!.id, { performanceId, labels });
      return { ok: true, reservationId: created!.id };
    },
    async checkout(db, reservationId) {
      const { performanceId, labels } = holds.get(reservationId)!;
      await db.update(seat).set({ heldUntil: null }).where(seats(performanceId, labels));
      return { ok: true, seats: labels };
    },
  };
}
