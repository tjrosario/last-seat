import { and, eq } from "drizzle-orm";
import type { Db } from "../src/db.ts";
import type { Booking } from "../src/rush.ts";
import { reservation, seat } from "../src/schema.ts";
import { seatMap } from "../src/seats.ts";

/** The usual bug: check that the seats are free, then book them, with nothing in between to stop another buyer. */
export function naive(): Booking {
  const holds = new Map<string, { performanceId: string; labels: string[] }>();
  // One seat per statement, so the comparison shows double sales instead of failing on a deadlock.
  const book = async (db: Db, performanceId: string, labels: string[], values: Partial<typeof seat.$inferInsert>) => {
    for (const label of labels) await db.update(seat).set(values).where(and(eq(seat.performanceId, performanceId), eq(seat.label, label)));
  };
  return {
    async hold(db, { performanceId, buyerId, labels, holdMs }) {
      const map = await seatMap(db, performanceId);
      if (map.some((s) => labels.includes(s.label) && s.state !== "free")) return { ok: false, reason: "taken" };
      const [created] = await db.insert(reservation).values({ performanceId, buyerId, seatCount: labels.length }).returning();
      await book(db, performanceId, labels, { reservationId: created!.id, heldUntil: new Date(Date.now() + holdMs) });
      holds.set(created!.id, { performanceId, labels });
      return { ok: true, reservationId: created!.id };
    },
    async checkout(db, reservationId) {
      const { performanceId, labels } = holds.get(reservationId)!;
      await book(db, performanceId, labels, { heldUntil: null });
      return { ok: true, seats: labels };
    },
  };
}
