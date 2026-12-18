import { and, asc, eq, gt, isNotNull, sql } from "drizzle-orm";
import type { Db } from "./db.ts";
import { uuidOrNull } from "./ids.ts";
import { performance, reservation, seat, show, ticket } from "./schema.ts";
import { type Lookup, visibleTo } from "./shows.ts";

/** How long picked seats stay yours while you pay. */
export const HOLD_MINUTES = 5;

const showColumns = { slug: show.slug, title: show.title, company: show.company, venue: show.venue };

/** A show's performance that hasn't started yet, with its show. Null for anything else, including demo rushes and shows the viewer can't see. */
export async function getPerformance(db: Db, id: string, { now = new Date(), viewerId }: Lookup = {}) {
  const [found] = await db
    .select({ id: performance.id, startsAt: performance.startsAt, show: showColumns })
    .from(performance)
    .innerJoin(show, eq(show.id, performance.showId))
    .where(and(eq(performance.id, id), gt(performance.startsAt, now), visibleTo(viewerId)));
  return found ? { ...found, startsAt: found.startsAt! } : null;
}

/** A reservation with its show and seats. `live` is a hold that still has every seat and time left. */
export async function getReservation(db: Db, id: string) {
  const [found] = await db
    .select({
      id: reservation.id,
      buyerId: reservation.buyerId,
      status: reservation.status,
      seatCount: reservation.seatCount,
      performanceId: reservation.performanceId,
      startsAt: performance.startsAt,
      show: showColumns,
    })
    .from(reservation)
    .innerJoin(performance, eq(performance.id, reservation.performanceId))
    .innerJoin(show, eq(show.id, performance.showId))
    .where(eq(reservation.id, id));
  if (!found) return null;
  // Seats from an expired hold can already belong to someone else, so the hold only counts while it still has all of them.
  const seats = await db
    .select({ label: seat.label, msLeft: sql<number>`extract(epoch from ${seat.heldUntil} - clock_timestamp()) * 1000`.mapWith(Number) })
    .from(seat)
    .where(eq(seat.reservationId, id))
    .orderBy(asc(seat.label));
  const msLeft = Math.min(...seats.map((s) => s.msLeft));
  const live = found.status === "held" && seats.length === found.seatCount && msLeft > 0;
  return { ...found, startsAt: found.startsAt!, seats: seats.map((s) => s.label), live, msLeft: live ? msLeft : 0 };
}

/** A reservation only when the id is a UUID and the buyer owns it. Anyone else's looks the same as one that doesn't exist. */
export async function ownedReservation(db: Db, rawId: string, buyerId: string) {
  const id = uuidOrNull(rawId);
  const found = id ? await getReservation(db, id) : null;
  return found?.buyerId === buyerId ? found : null;
}

/** The buyer's hold on a performance that is still live, if there is one. */
export async function liveHold(db: Db, performanceId: string, buyerId: string) {
  const held = await db
    .selectDistinct({ id: reservation.id })
    .from(reservation)
    .innerJoin(seat, eq(seat.reservationId, reservation.id))
    .where(
      and(
        eq(reservation.performanceId, performanceId),
        eq(reservation.buyerId, buyerId),
        eq(reservation.status, "held"),
        gt(seat.heldUntil, sql`clock_timestamp()`),
      ),
    );
  for (const { id } of held) {
    const found = await getReservation(db, id);
    if (found?.live) return found;
  }
  return null;
}

/** Every confirmed booking the buyer has for a show, soonest first, with its seats. */
export async function myTickets(db: Db, buyerId: string) {
  const rows = await db
    .select({
      reservationId: reservation.id,
      startsAt: performance.startsAt,
      show: showColumns,
      seats: sql<string[]>`array_agg(${ticket.seatLabel} order by ${ticket.seatLabel})`,
    })
    .from(reservation)
    .innerJoin(ticket, eq(ticket.reservationId, reservation.id))
    .innerJoin(performance, eq(performance.id, reservation.performanceId))
    .innerJoin(show, eq(show.id, performance.showId))
    .where(and(eq(reservation.buyerId, buyerId), eq(reservation.status, "confirmed"), isNotNull(performance.startsAt)))
    .groupBy(reservation.id, performance.id, show.id)
    .orderBy(asc(performance.startsAt));
  return rows.map((row) => ({ ...row, startsAt: row.startsAt! }));
}
