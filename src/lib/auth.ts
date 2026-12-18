import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { anonymous } from "better-auth/plugins";
import * as schema from "@/auth/schema.ts";
import { ROLES } from "@/auth/guests.ts";
import { database, databaseReady } from "@/lib/database";

// Off Vercel (local dev, tests, CI) a fixed secret is fine. On Vercel a missing one fails loudly.
const LOCAL_SECRET = "last-seat-local-only-secret-not-for-production";

function create() {
  return betterAuth({
    database: drizzleAdapter(database(), { provider: "pg", schema }),
    secret: process.env.BETTER_AUTH_SECRET ?? (process.env.VERCEL ? undefined : LOCAL_SECRET),
    baseURL: process.env.BETTER_AUTH_URL ?? { allowedHosts: ["localhost:*", "127.0.0.1:*"], protocol: "http" },
    user: { additionalFields: { role: { type: [...ROLES], required: true, defaultValue: "parent", input: false } } },
    advanced: { database: { generateId: "uuid" } },
    telemetry: { enabled: false },
    // nextCookies stays last, so server actions can set the session cookie.
    plugins: [anonymous({ generateName: () => "Guest parent" }), nextCookies()],
  });
}

/** False on a Vercel deploy without a database or secret, like a preview, where the site runs signed out. */
export const authReady = () => databaseReady() && (!process.env.VERCEL || Boolean(process.env.BETTER_AUTH_SECRET));

// Created on first use, so builds never connect.
const shared = globalThis as { lastSeatAuth?: ReturnType<typeof create> };
export const getAuth = () => (shared.lastSeatAuth ??= create());
