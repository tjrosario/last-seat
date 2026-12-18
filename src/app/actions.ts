"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assignRole, isRole, sweepGuests } from "@/auth/guests.ts";
import { getAuth } from "@/lib/auth";
import { database } from "@/lib/database";

/** Back to the page the form was on, with the header redrawn for whoever is signed in now. */
async function done(): Promise<never> {
  const from = (await headers()).get("referer");
  revalidatePath("/", "layout");
  // Only the path is kept, so the redirect can't leave the site.
  redirect(from && URL.canParse(from) ? new URL(from).pathname : "/");
}

/** Signs in as a throwaway guest with the chosen role. A guest who is already signed in just switches role. */
export async function tryAs(formData: FormData) {
  const role = formData.get("role");
  if (!isRole(role)) throw new Error("Unknown role");
  const auth = getAuth();
  const current = await auth.api.getSession({ headers: await headers() });
  const userId = current?.user.isAnonymous ? current.user.id : (await auth.api.signInAnonymous({ headers: await headers() }))!.user.id;
  const db = database();
  await assignRole(db, userId, role);
  await sweepGuests(db, { keep: userId });
  await done();
}

export async function signOut() {
  await getAuth().api.signOut({ headers: await headers() });
  await done();
}
