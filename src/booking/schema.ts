import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true });

export const performance = pgTable("performance", {
  id: uuid().primaryKey().defaultRandom(),
  title: text().notNull(),
  /** Set on demo performances only. Past this time, the next rush deletes it. */
  expiresAt: at("expires_at"),
});

export const reservationStatus = pgEnum("reservation_status", ["held", "confirmed", "released"]);

export const reservation = pgTable("reservation", {
  id: uuid().primaryKey().defaultRandom(),
  performanceId: uuid("performance_id").notNull().references(() => performance.id),
  buyerId: text("buyer_id").notNull(),
  seatCount: integer("seat_count").notNull(),
  status: reservationStatus().notNull().default("held"),
  createdAt: at("created_at").notNull().defaultNow(),
});

/** Free: no reservation. Held: reservation and `heldUntil`. Sold: reservation and no `heldUntil`. */
export const seat = pgTable(
  "seat",
  {
    performanceId: uuid("performance_id").notNull().references(() => performance.id),
    label: text().notNull(),
    reservationId: uuid("reservation_id").references(() => reservation.id),
    heldUntil: at("held_until"),
  },
  (t) => [
    primaryKey({ columns: [t.performanceId, t.label] }),
    index("seat_reservation_idx").on(t.reservationId),
    check("seat_hold_has_reservation", sql`${t.heldUntil} is null or ${t.reservationId} is not null`),
  ],
);

/** Append-only. The unique constraint refuses a second ticket for a seat even if the hold logic is wrong. */
export const ticket = pgTable(
  "ticket",
  {
    id: uuid().primaryKey().defaultRandom(),
    performanceId: uuid("performance_id").notNull(),
    seatLabel: text("seat_label").notNull(),
    reservationId: uuid("reservation_id").notNull().references(() => reservation.id),
  },
  (t) => [
    unique("ticket_one_per_seat").on(t.performanceId, t.seatLabel),
    foreignKey({ columns: [t.performanceId, t.seatLabel], foreignColumns: [seat.performanceId, seat.label] }),
  ],
);
