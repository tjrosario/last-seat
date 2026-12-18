import { randomBytes } from "node:crypto";
import { and, asc, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Db } from "./db.ts";
import { DEMO_SEATS, seatLabels } from "./labels.ts";
import { performance, seat, show } from "./schema.ts";
import { available, schedulePerformances } from "./seats.ts";

/** Caps per guest, so one visitor can't fill the database. */
export const STAFF_LIMITS = { shows: 5, performancesPerShow: 12 };

export type NewShow = { title: string; company: string; venue: string; blurb: string };

/** "The Music Man" becomes "the-music-man-" plus a short random tail, so two guests can use the same title. */
const slugFor = (title: string) => {
  const words = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `${words || "show"}-${randomBytes(3).toString("hex")}`;
};

/** Creates a show owned by the guest. Refuses once they have the most allowed. */
export async function createShow(db: Db, ownerId: string, values: NewShow) {
  return db.transaction(async (tx) => {
    // One create at a time per owner, so two tabs can't both slip under the cap.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"create-show:" + ownerId}, 0))`);
    if ((await tx.$count(show, eq(show.createdBy, ownerId))) >= STAFF_LIMITS.shows) return { ok: false as const, reason: "limit" as const };
    const [created] = await tx
      .insert(show)
      .values({ ...values, slug: slugFor(values.title), createdBy: ownerId })
      .returning({ slug: show.slug });
    return { ok: true as const, slug: created!.slug };
  });
}

export type AddRefusal = "not-found" | "past" | "limit" | "taken";

/** Adds a performance with the standard 40 seats to one of the guest's own shows. */
export async function addPerformance(
  db: Db,
  ownerId: string,
  slug: string,
  startsAt: Date,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; reason: AddRefusal }> {
  const [owned] = await db
    .select({ id: show.id, title: show.title })
    .from(show)
    .where(and(eq(show.slug, slug), eq(show.createdBy, ownerId)));
  if (!owned) return { ok: false, reason: "not-found" };
  if (startsAt <= now) return { ok: false, reason: "past" };
  if ((await db.$count(performance, eq(performance.showId, owned.id))) >= STAFF_LIMITS.performancesPerShow) return { ok: false, reason: "limit" };
  const created = await schedulePerformances(db, { title: owned.title, showId: owned.id }, [startsAt], seatLabels(DEMO_SEATS));
  return created.length === 1 ? { ok: true } : { ok: false, reason: "taken" };
}

const tally = (where: ReturnType<typeof and>) => sql<number>`count(*) filter (where ${where})`.mapWith(Number);

/** The guest's shows, newest first, each with every performance and how its seats are selling. */
export async function staffShows(db: Db, ownerId: string) {
  const shows = await db
    .select({ id: show.id, slug: show.slug, title: show.title, company: show.company, venue: show.venue })
    .from(show)
    .where(eq(show.createdBy, ownerId))
    .orderBy(sql`${show.createdAt} desc`);
  const performances = await db
    .select({
      showId: performance.showId,
      id: performance.id,
      startsAt: performance.startsAt,
      seats: count(),
      sold: tally(and(isNotNull(seat.reservationId), isNull(seat.heldUntil))),
      held: tally(and(isNotNull(seat.heldUntil), sql`${seat.heldUntil} > clock_timestamp()`)),
      free: tally(available),
    })
    .from(performance)
    .innerJoin(seat, eq(seat.performanceId, performance.id))
    .where(sql`${performance.showId} in (select ${show.id} from ${show} where ${show.createdBy} = ${ownerId})`)
    .groupBy(performance.id)
    .orderBy(asc(performance.startsAt));
  return shows.map((s) => {
    const mine = performances.filter((p) => p.showId === s.id).map((p) => ({ ...p, startsAt: p.startsAt! }));
    return { ...s, performances: mine, sold: mine.reduce((sum, p) => sum + p.sold, 0) };
  });
}
