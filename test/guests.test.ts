import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { assignRole, sweepGuests } from "../src/auth/guests.ts";
import { session, user } from "../src/auth/schema.ts";
import { connect, type Db, LOCAL_DATABASE_URL } from "../src/booking/db.ts";
import { open } from "../src/booking/migrate.ts";

let db: Db;
let close: () => Promise<void>;
const made: string[] = [];

beforeAll(async () => {
  ({ db, close } = await open());
});
afterAll(async () => {
  await db.delete(user).where(inArray(user.id, made));
  await close();
});

async function person({ guest, hoursOld }: { guest: boolean; hoursOld: number }) {
  const id = randomUUID();
  made.push(id);
  await db.insert(user).values({ id, name: "Test", email: `${id}@test.invalid`, isAnonymous: guest, createdAt: new Date(Date.now() - hoursOld * 3_600_000) });
  await db.insert(session).values({ token: randomUUID(), userId: id, expiresAt: new Date(Date.now() + 3_600_000), updatedAt: new Date() });
  return id;
}
const exists = async (id: string) => (await db.$count(user, eq(user.id, id))) === 1;

test("sweeping deletes guests older than a day, with their sessions, and nobody else", async () => {
  const oldGuest = await person({ guest: true, hoursOld: 25 });
  const newGuest = await person({ guest: true, hoursOld: 1 });
  const oldMember = await person({ guest: false, hoursOld: 25 });

  expect(await sweepGuests(db)).toBeGreaterThanOrEqual(1);
  expect(await exists(oldGuest)).toBe(false);
  expect(await db.$count(session, eq(session.userId, oldGuest))).toBe(0);
  expect(await exists(newGuest)).toBe(true);
  expect(await exists(oldMember)).toBe(true);
});

test("the day is counted the same whatever the database's time zone", async () => {
  const url = new URL(process.env.DATABASE_URL ?? LOCAL_DATABASE_URL);
  url.searchParams.set("TimeZone", "Etc/GMT+12");
  const west = connect(2, url.toString());
  try {
    const oldGuest = await person({ guest: true, hoursOld: 25 });
    const newGuest = await person({ guest: true, hoursOld: 23 });
    await sweepGuests(west.db);
    expect(await exists(oldGuest)).toBe(false);
    expect(await exists(newGuest)).toBe(true);
  } finally {
    await west.close();
  }
});

test("sweeping spares the guest who is signing in, however old", async () => {
  const signingIn = await person({ guest: true, hoursOld: 30 });
  await sweepGuests(db, { keep: signingIn });
  expect(await exists(signingIn)).toBe(true);
});

test("assigning a role also names the guest after it", async () => {
  const id = await person({ guest: true, hoursOld: 0 });
  await assignRole(db, id, "staff");
  expect(await db.select({ role: user.role, name: user.name }).from(user).where(eq(user.id, id))).toEqual([{ role: "staff", name: "Guest staff" }]);
  await assignRole(db, id, "parent");
  expect(await db.select({ role: user.role, name: user.name }).from(user).where(eq(user.id, id))).toEqual([{ role: "parent", name: "Guest parent" }]);
});
