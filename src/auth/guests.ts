import { and, eq, lt, ne } from "drizzle-orm";
import type { Db } from "../booking/db.ts";
import { user } from "./schema.ts";

export const ROLES = ["parent", "staff"] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

const NAMES: Record<Role, string> = { parent: "Guest parent", staff: "Guest staff" };
/** How long a guest account lasts before the next sign-in deletes it. */
export const GUEST_TTL_HOURS = 24;

/** Gives a user the role and the matching guest name. */
export const assignRole = (db: Db, userId: string, role: Role) => db.update(user).set({ role, name: NAMES[role] }).where(eq(user.id, userId));

/** Deletes guest accounts older than a day, except `keep`. Their sessions go with them. */
export async function sweepGuests(db: Db, { olderThanHours = GUEST_TTL_HOURS, keep }: { olderThanHours?: number; keep?: string } = {}) {
  // created_at has no time zone, so the cutoff is a JS Date written the same way Better Auth writes it.
  const cutoff = new Date(Date.now() - olderThanHours * 3_600_000);
  const gone = await db
    .delete(user)
    .where(and(eq(user.isAnonymous, true), lt(user.createdAt, cutoff), keep ? ne(user.id, keep) : undefined))
    .returning({ id: user.id });
  return gone.length;
}
