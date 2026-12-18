import { and, eq, inArray, lt, ne } from "drizzle-orm";
import type { Db } from "../booking/db.ts";
import { reservation, seat } from "../booking/schema.ts";
import { user } from "./schema.ts";

export const ROLES = ["parent", "staff"] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

const NAMES: Record<Role, string> = { parent: "Guest parent", staff: "Guest staff" };
/** How long a guest account lasts before the next sign-in deletes it. */
export const GUEST_TTL_HOURS = 24;

/** Gives a user the role and the matching guest name. */
export const assignRole = (db: Db, userId: string, role: Role) => db.update(user).set({ role, name: NAMES[role] }).where(eq(user.id, userId));

/** Deletes guest accounts older than a day, except `keep`. Their sessions go with them, and their seats go back on sale. */
export async function sweepGuests(db: Db, { olderThanHours = GUEST_TTL_HOURS, keep }: { olderThanHours?: number; keep?: string } = {}) {
  // created_at has no time zone, so the cutoff is a JS Date written the same way Better Auth writes it.
  const cutoff = new Date(Date.now() - olderThanHours * 3_600_000);
  return db.transaction(async (tx) => {
    const gone = await tx
      .delete(user)
      .where(and(eq(user.isAnonymous, true), lt(user.createdAt, cutoff), keep ? ne(user.id, keep) : undefined))
      .returning({ id: user.id });
    const ids = gone.map((g) => g.id);
    if (ids.length > 0) {
      // Bookings point at buyers by id with no foreign key, so they're cleared here. Deleting a reservation deletes its tickets.
      const theirs = tx.select({ id: reservation.id }).from(reservation).where(inArray(reservation.buyerId, ids));
      await tx.update(seat).set({ reservationId: null, heldUntil: null }).where(inArray(seat.reservationId, theirs));
      await tx.delete(reservation).where(inArray(reservation.buyerId, ids));
    }
    return ids.length;
  });
}
