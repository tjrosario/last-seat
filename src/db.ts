import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const LOCAL = "postgres://lastseat:lastseat@127.0.0.1:54329/lastseat";

/** Opens a pool and applies migrations. Each pooled connection is a separate Postgres session. */
export async function open(max = 40, url = process.env.DATABASE_URL ?? LOCAL) {
  const client = postgres(url, { max, onnotice: () => {} });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  return { db, close: () => client.end() };
}

export type Db = Awaited<ReturnType<typeof open>>["db"];
