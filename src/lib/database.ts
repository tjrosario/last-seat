import { connect } from "@/booking/db.ts";

// Kept across hot reloads and requests on the same instance, which would otherwise open a new pool each time.
const shared = globalThis as { lastSeatDb?: ReturnType<typeof connect> };

/** The app's one pool. Opened on first use, so builds never connect. */
export const database = () => (shared.lastSeatDb ??= connect(20)).db;
