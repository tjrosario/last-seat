"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPerformance, getReservation, HOLD_MINUTES } from "@/booking/reservations.ts";
import { checkout, hold, release, SEAT_LIMIT } from "@/booking/seats.ts";
import { database } from "@/lib/database";
import { getViewer } from "@/lib/viewer";

const holdInput = z.object({
  performanceId: z.uuid(),
  labels: z
    .array(z.string().regex(/^[A-Z]\d{2}$/))
    .min(1)
    .max(SEAT_LIMIT),
});

export type HoldRefusal = "signed-out" | "gone" | "invalid" | "unknown-seat" | "limit" | "taken";

/** Holds the picked seats for the signed-in viewer and moves on to paying. Returns why when it can't. */
export async function holdSeats(performanceId: string, labels: string[]): Promise<HoldRefusal> {
  const viewer = await getViewer();
  if (!viewer) return "signed-out";
  const input = holdInput.safeParse({ performanceId, labels });
  if (!input.success) return "invalid";
  const db = database();
  if (!(await getPerformance(db, input.data.performanceId))) return "gone";
  const held = await hold(db, { ...input.data, buyerId: viewer.id, holdMs: HOLD_MINUTES * 60_000 });
  if (!held.ok) return held.reason === "taken" || held.reason === "limit" || held.reason === "unknown-seat" ? held.reason : "invalid";
  redirect(`/checkout/${held.reservationId}`);
}

/** The viewer's own reservation from a form, or a 404-style redirect home when it isn't theirs. */
async function ownReservation(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("reservationId"));
  const viewer = await getViewer();
  const found = id.success && viewer ? await getReservation(database(), id.data) : null;
  if (!found || found.buyerId !== viewer!.id) redirect("/tickets");
  return found;
}

/** Pretends to take payment, then turns the hold into tickets. */
export async function pay(formData: FormData) {
  const found = await ownReservation(formData);
  const paid = await checkout(database(), found.id);
  revalidatePath("/", "layout");
  redirect(paid.ok ? `/tickets?booked=${found.id}` : `/checkout/${found.id}`);
}

/** Gives a hold back before it runs out and returns to the seat map. */
export async function giveBack(formData: FormData) {
  const found = await ownReservation(formData);
  await release(database(), found.id);
  redirect(`/performances/${found.performanceId}`);
}
