"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type AddRefusal, addPerformance, createShow } from "@/booking/staff.ts";
import { database } from "@/lib/database";
import { getViewer } from "@/lib/viewer";
import { fromVenueInput } from "@/lib/when";

/** What a staff form shows after submitting: an error with what was typed, so the reset form can refill it, or nothing when it worked. */
export type FormState = { error: string; values: Record<string, string> } | null;

const refuse = (error: string, formData: FormData): FormState => ({
  error,
  values: Object.fromEntries([...formData].map(([key, value]) => [key, String(value)])),
});

const text = (max: number) => z.string().trim().min(1, "Fill in every field.").max(max, `Keep each field under ${max} characters.`);
const showInput = z.object({ title: text(80), company: text(80), venue: text(80), blurb: text(400) });

/** The signed-in guest when they're staff, so parents can't reach these even by posting directly. */
async function staff() {
  const viewer = await getViewer();
  return viewer?.role === "staff" ? viewer : null;
}

export async function createShowAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await staff();
  if (!viewer) return refuse("Switch to theater staff to create shows.", formData);
  const input = showInput.safeParse(Object.fromEntries(formData));
  if (!input.success) return refuse(input.error.issues[0]!.message, formData);
  const created = await createShow(database(), viewer.id, input.data);
  if (!created.ok)
    return refuse(
      created.reason === "full" ? "The demo has as many guest shows as it can hold. Try again tomorrow." : "That's the most shows one guest can create.",
      formData,
    );
  revalidatePath("/staff");
  return null;
}

const ADD_ERRORS: Record<AddRefusal | "invalid", string> = {
  invalid: "Pick a date and time that exists.",
  "not-found": "That show isn't one of yours.",
  past: "Pick a time that hasn't happened yet.",
  limit: "That's the most performances one show can have.",
  taken: "There's already a performance at that time.",
};

export async function addPerformanceAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await staff();
  if (!viewer) return refuse("Switch to theater staff to add performances.", formData);
  const startsAt = fromVenueInput(String(formData.get("startsAt")));
  if (!startsAt) return refuse(ADD_ERRORS.invalid, formData);
  const added = await addPerformance(database(), viewer.id, String(formData.get("slug")), startsAt);
  if (!added.ok) return refuse(ADD_ERRORS[added.reason], formData);
  revalidatePath("/staff");
  return null;
}
