import { and, asc, count, eq, gt, inArray, isNotNull, isNull, lte, or, type SQL, sql } from "drizzle-orm";
import type { Db } from "./db.ts";
import { performance, reservation, seat, ticket } from "./schema.ts";

export const SEAT_LIMIT = 6;

type Reason = "invalid" | "unknown-seat" | "limit" | "taken" | "expired" | "not-found" | "confirmed";
type Refusal = { ok: false; reason: Reason };
export type HoldResult = { ok: true; reservationId: string } | Refusal;
export type CheckoutResult = { ok: true; seats: string[] } | Refusal;
export type SeatState = { label: string; state: "free" | "held" | "sold" };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// now() is fixed when a transaction starts, so it goes stale while waiting on a lock.
const clock = sql`clock_timestamp()`;
export const available = or(isNull(seat.reservationId), lte(seat.heldUntil, clock));

/** Thrown inside a transaction so that a refusal also rolls it back. */
class Refused extends Error {
  readonly reason: Reason;
  constructor(reason: Reason) {
    super(reason);
    this.reason = reason;
  }
}

async function attempt<T extends { ok: true }>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T | Refusal> {
  try {
    return await db.transaction(work);
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reason: error.reason };
    throw error;
  }
}

const lockSeats = (tx: Tx, where: ReturnType<typeof and>, options?: { skipLocked: true }) =>
  tx.select({ label: seat.label }).from(seat).where(where).orderBy(asc(seat.label)).for("update", options);

/** One change at a time per buyer, so several tabs can't add up to more than the limit. */
export const lockBuyer = (tx: Tx, performanceId: string, buyerId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${performanceId}::uuid::text || ':' || ${buyerId}::text, 0))`);

async function lockReservation(tx: Tx, id: string) {
  const [found] = await tx.select().from(reservation).where(eq(reservation.id, id)).for("update");
  if (!found) throw new Refused("not-found");
  return found;
}

type NewPerformance = { title: string; expiresAt?: SQL; showId?: string; startsAt?: Date };

/** Creates the performance and its seats. Returns null when that show already has a performance at that time. */
/** Inserts a performance with its seats inside the caller's transaction. Null when one already starts at that time. */
export async function insertPerformance(tx: Tx, values: NewPerformance, labels: string[]) {
  const [created] = await tx.insert(performance).values(values).onConflictDoNothing().returning({ id: performance.id });
  if (!created) return null;
  await tx.insert(seat).values(labels.map((label) => ({ performanceId: created.id, label })));
  return created.id;
}

export const createPerformance = async (db: Db, title: string, labels: string[]) => (await db.transaction((tx) => insertPerformance(tx, { title }, labels)))!;

/** Adds a show's performances in one transaction, skipping start times it already has. Returns the ids it created. */
export const schedulePerformances = (db: Db, values: Required<Pick<NewPerformance, "title" | "showId">>, times: Date[], labels: string[]) =>
  db.transaction(async (tx) => {
    const created: string[] = [];
    for (const startsAt of times) {
      const id = await insertPerformance(tx, { ...values, startsAt }, labels);
      if (id) created.push(id);
    }
    return created;
  });

/** Creates a demo performance unless `limit` are already running. Also deletes any whose time ran out. */
export async function claimDemo(db: Db, labels: string[], { limit, ttlMs }: { limit: number; ttlMs: number }) {
  return db.transaction(async (tx) => {
    // One claim at a time, so two visitors can't both take the last place.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('demo-claim', 0))`);
    // A delete stuck behind a frozen rush fails this request, not every claim queued behind it.
    await tx.execute(sql`set local lock_timeout = '2s'`);
    const stale = await tx.select({ id: performance.id }).from(performance).where(lte(performance.expiresAt, clock));
    await removePerformances(tx, stale.map((row) => row.id));
    const [found] = await tx.select({ running: count() }).from(performance).where(isNotNull(performance.expiresAt));
    if (found!.running >= limit) return null;
    return insertPerformance(tx, { title: "Rush", expiresAt: sql`${clock} + ${ttlMs} * interval '1 millisecond'` }, labels);
  });
}

/** Holds every requested seat, or none of them. */
export async function hold(db: Db, request: { performanceId: string; buyerId: string; labels: string[]; holdMs: number }): Promise<HoldResult> {
  const { performanceId, buyerId, holdMs } = request;
  const labels = [...new Set(request.labels)];
  if (labels.length === 0) return { ok: false, reason: "invalid" };
  if (labels.length > SEAT_LIMIT) return { ok: false, reason: "limit" };

  return attempt(db, async (tx) => {
    await lockBuyer(tx, performanceId, buyerId);
    const wanted = and(eq(seat.performanceId, performanceId), inArray(seat.label, labels));
    if ((await tx.$count(seat, wanted)) !== labels.length) throw new Refused("unknown-seat");
    // Never wait for a seat: a queue here would also block the buyer who is paying for it.
    if ((await lockSeats(tx, and(wanted, available), { skipLocked: true })).length !== labels.length) throw new Refused("taken");

    const [owned] = await tx
      .select({ seats: count() })
      .from(seat)
      .innerJoin(reservation, eq(reservation.id, seat.reservationId))
      .where(and(eq(seat.performanceId, performanceId), eq(reservation.buyerId, buyerId), or(isNull(seat.heldUntil), gt(seat.heldUntil, clock))));
    if (owned!.seats + labels.length > SEAT_LIMIT) throw new Refused("limit");

    const [created] = await tx.insert(reservation).values({ performanceId, buyerId, seatCount: labels.length }).returning({ id: reservation.id });
    const held = await tx
      .update(seat)
      .set({ reservationId: created!.id, heldUntil: sql`clock_timestamp() + ${holdMs} * interval '1 millisecond'` })
      .where(and(wanted, available))
      .returning({ label: seat.label });
    if (held.length !== labels.length) throw new Refused("taken");
    return { ok: true, reservationId: created!.id };
  });
}

/** Turns a live hold into tickets. Repeating it returns the same seats. */
export async function checkout(db: Db, reservationId: string): Promise<CheckoutResult> {
  return attempt(db, async (tx) => {
    const found = await lockReservation(tx, reservationId);
    if (found.status === "released") throw new Refused("expired");
    await lockBuyer(tx, found.performanceId, found.buyerId);
    const mine = eq(seat.reservationId, reservationId);
    const locked = await lockSeats(tx, mine);
    if (found.status === "confirmed") return { ok: true, seats: locked.map((s) => s.label) };

    const sold = await tx
      .update(seat)
      .set({ heldUntil: null })
      .where(and(mine, gt(seat.heldUntil, clock)))
      .returning({ label: seat.label });
    if (sold.length !== found.seatCount) throw new Refused("expired");
    await tx.insert(ticket).values(sold.map((s) => ({ performanceId: found.performanceId, seatLabel: s.label, reservationId })));
    await tx.update(reservation).set({ status: "confirmed" }).where(eq(reservation.id, reservationId));
    return { ok: true, seats: sold.map((s) => s.label).sort() };
  });
}

/** Gives a hold back early. Sold seats can't be released. */
export async function release(db: Db, reservationId: string): Promise<{ ok: true } | Refusal> {
  return attempt(db, async (tx) => {
    const found = await lockReservation(tx, reservationId);
    if (found.status === "confirmed") throw new Refused("confirmed");
    const mine = eq(seat.reservationId, reservationId);
    await lockSeats(tx, mine);
    await tx.update(seat).set({ reservationId: null, heldUntil: null }).where(mine);
    await tx.update(reservation).set({ status: "released" }).where(eq(reservation.id, reservationId));
    return { ok: true };
  });
}

export async function seatMap(db: Db, performanceId: string): Promise<SeatState[]> {
  return db
    .select({
      label: seat.label,
      state: sql<SeatState["state"]>`case when ${available} then 'free' when ${seat.heldUntil} is null then 'sold' else 'held' end`,
    })
    .from(seat)
    .where(eq(seat.performanceId, performanceId))
    .orderBy(asc(seat.label));
}

/** Deletes a performance with its seats, reservations and tickets. Only for demo data. */
async function removePerformances(tx: Tx, ids: string[]) {
  if (ids.length === 0) return;
  await tx.delete(ticket).where(inArray(ticket.performanceId, ids));
  await tx.delete(seat).where(inArray(seat.performanceId, ids));
  await tx.delete(reservation).where(inArray(reservation.performanceId, ids));
  await tx.delete(performance).where(inArray(performance.id, ids));
}

export const deletePerformance = (db: Db, performanceId: string) => db.transaction((tx) => removePerformances(tx, [performanceId]));
