import { headers } from "next/headers";
import { cache } from "react";
import { isRole, type Role } from "@/auth/guests.ts";
import { authReady, getAuth } from "@/lib/auth";

export type Viewer = { id: string; name: string; role: Role; guest: boolean };

/** Who is signed in, read once per request. Null when nobody is or sign-in isn't set up here. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!authReady()) return null;
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, name, role, isAnonymous } = session.user;
  return { id, name, role: isRole(role) ? role : "parent", guest: Boolean(isAnonymous) };
});
