import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db.ts";

/** Opens a pool and applies migrations. */
export async function open() {
  const connection = connect();
  await migrate(connection.db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  return connection;
}

if (import.meta.main) await (await open()).close();
