import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export const LOCAL_DATABASE_URL = "postgres://lastseat:lastseat@127.0.0.1:54329/lastseat";

/** Opens a pool. Each pooled connection is a separate Postgres session. */
export function connect(max = 40, url = process.env.DATABASE_URL ?? LOCAL_DATABASE_URL) {
  // On Vercel, a missing URL is a setup mistake, not a reason to look for a local database.
  if (process.env.VERCEL && url === LOCAL_DATABASE_URL) throw new Error("DATABASE_URL is not set for this Vercel environment");
  const client = postgres(url, { max, idle_timeout: 20, onnotice: () => {} });
  return { db: drizzle(client), close: () => client.end() };
}

export type Db = ReturnType<typeof connect>["db"];
