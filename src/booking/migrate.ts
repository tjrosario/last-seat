import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db.ts";

/** Opens a pool and applies migrations. Uses the direct URL when there is one, since a pooler can't run migrations. */
export async function open() {
  const connection = connect(undefined, process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
  await migrate(connection.db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  return connection;
}

// Preview deployments have no database of their own, so only production migrates.
if (import.meta.main && process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") console.log("Skipping migrations outside production");
else if (import.meta.main) await (await open()).close();
