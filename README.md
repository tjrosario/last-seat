# Last Seat

Ticketing for school plays and community theaters, built so that no seat is ever sold twice.

The page sends 200 simulated buyers after 40 seats and shows the live seat map. A second button runs the same rush against the usual "check, then book" code, so you can watch seats get sold more than once.

Try it at **https://last-seat-chi.vercel.app**.

![A seat map with several seats marked as sold more than once](docs/usual-bug.png)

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
