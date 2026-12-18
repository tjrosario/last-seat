import { and, eq, lt, sql } from "drizzle-orm";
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

/** Deletes guest accounts older than a day. Their sessions go with them. */
export async function sweepGuests(db: Db, olderThanHours = GUEST_TTL_HOURS) {
  const gone = await db
    .delete(user)
    .where(and(eq(user.isAnonymous, true), lt(user.createdAt, sql`now() - make_interval(hours => ${olderThanHours})`)))
    .returning({ id: user.id });
  return gone.length;
}
