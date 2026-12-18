# Last Seat

Ticketing for school plays and community theaters, built so that no seat is ever sold twice.

The page sends 200 simulated buyers after 40 seats and shows the live seat map. A second button runs the same rush against the usual "check, then book" code, so you can watch seats get sold more than once.

Try it at **https://last-seat-chi.vercel.app**.

![A rush against the usual "check, then book" code, ending with many seats sold more than once](docs/rush.gif)

## Run it

Needs Node 24 or later, [Bun](https://bun.sh) and Docker.

```sh
bun install
bun run db:up
bun run dev
```

`bun run rush 10` runs ten full-speed rushes in the terminal. `bun run test` covers the booking code. For the page, run `bunx playwright install chromium` once, then `bun run build && bun run test:e2e`.

The rush counts what buyers were told, so it catches a double sale even if the database looks fine.

## Deploy

It is set up for free plans on Vercel (Hobby) and Neon (Free), neither of which needs a card. When a free limit runs out, the site stops working until the limit resets. Nothing is billed.

1. Import the repo into Vercel. The first deploy fails with "DATABASE_URL is not set" until the database is added.
2. In the project's Storage tab, add a Neon database on the Free plan, in the region closest to the functions (Washington, D.C. by default). Connect it to Production only, so local dev and tests can never reach it. This sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
3. Redeploy. Production builds apply migrations over the direct URL before `next build`.

Preview deployments have no database, so they skip migrations and the rush fails on them.

`vercel.json` also lets the rush route see when a visitor leaves, so their rush stops instead of running to its time limit.

## Architecture

One Next.js app on Vercel, talking to one Postgres database on Neon. There is no queue, cache or separate backend: Postgres row locks do the hard part.

```mermaid
flowchart LR
  page["Browser<br/>seat map (React)"] -- "POST /api/rush" --> route["Rush route<br/>Vercel function"]
  route -- "one JSON line per frame" --> page
  route --> claim["claimDemo<br/>limit 3 at once,<br/>clear expired demos"]
  route --> demo["runDemo<br/>200 simulated buyers,<br/>map every 120 ms,<br/>delete when done"]
  demo --> safe["hold / checkout<br/>row locks, SKIP LOCKED"]
  demo -. "usual bug" .-> naive["check, then book"]
  claim & safe & naive --> db[("Postgres on Neon<br/>performance, seat,<br/>reservation, ticket")]
```

- **Booking** lives in `src/booking/`: the schema, `hold`, `checkout` and `release` in `seats.ts`, the crowd in `rush.ts`, the paced demo in `demo.ts`, and the deliberately broken version in `naive.ts`.
- **The page** is `src/app/page.tsx` plus `src/components/`. It reads the stream with `src/lib/read-rush.ts` and redraws the map on each frame.
- **Each rush cleans up after itself**, even when it fails part way or the visitor leaves. A rush the host kills outright is deleted by the next one, once its 90 seconds are up.

Why it's built this way is written up in [docs/decisions](docs/decisions):

1. [Row locks that skip, never wait](docs/decisions/0001-row-locks-skip-never-wait.md)
2. [One row per seat, holds that expire by timestamp](docs/decisions/0002-one-row-per-seat.md)
3. [Limit rushes in Postgres, not in a separate store](docs/decisions/0003-limit-rushes-in-postgres.md)
4. [Test what buyers were told, and break the code to prove it](docs/decisions/0004-test-what-buyers-were-told.md)

## How it works

- A hold takes every requested seat or none, and runs out on its own. No cleanup job is needed to free a seat.
- A request never waits for a seat someone else is taking. It is refused, and the buyer picks again. That prevents deadlocks, and keeps the crowd from blocking the buyer who is paying.
- Each buyer can have up to 6 seats per performance, counting held and bought seats across all their tabs.
- Paying twice for the same hold returns the same tickets.
- A unique constraint on tickets refuses a second sale even if the code above it is wrong.

## Known limits

- Not all 200 buyers reach the database at the same moment. The connection pool allows 40 at once in the tests and 20 on the page.
- When two buyers want the same free seats at the same instant, both can be refused and have to pick again.
- The stress test runs on one machine against local Postgres, not over the internet or on free hosting.
- Three rushes can run at once, and a fourth visitor is asked to try again. One visitor can still start rushes back to back.
- No payments yet. A real payment can finish after a hold runs out, which needs its own handling.
- Nothing is fair about who wins a seat yet. There is no waiting room or waitlist.
