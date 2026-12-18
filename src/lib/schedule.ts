import { connection } from "next/server";
import { cache } from "react";
import { ensureSchedule } from "@/booking/shows.ts";
import { database, databaseReady } from "@/lib/database";

/** The pool with the seeded schedule topped up, once per request. Null without a database, like on a preview. */
export const scheduledDatabase = cache(async () => {
  await connection();
  if (!databaseReady()) return null;
  const db = database();
  await ensureSchedule(db);
  return db;
});
