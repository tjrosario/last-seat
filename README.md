# Last Seat

Ticketing for school plays and community theaters, built so that no seat is ever sold twice.

The home page sends 200 simulated buyers after 40 seats and shows the live seat map. A second button runs the same rush against the usual "check, then book" code, so you can watch seats get sold more than once.

Around that sits a small box office: three school shows with weekend performances, seat picking with a timed hold, a pretend checkout, a tickets page, and a dashboard where theater staff schedule their own shows and watch them sell.

Try it at **https://last-seat-chi.vercel.app**.

![A rush against the usual "check, then book" code, ending with many seats sold more than once](docs/rush.gif)

## Try it

Signing in takes one click and no email. Each guest account lasts a day.

- **As a parent:** open Shows, choose a performance and pick up to 6 seats. They're held for 5 minutes while you pay (nothing is charged), then they show up under My tickets.
- **As theater staff:** open the Dashboard, create a show and add performances. Shows you create are only visible to you. Switch to a parent to book seats in one, then switch back to see the sale.

![Picking seats for a performance: two seats picked, the total, and the hold button](docs/booking.png)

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
3. Add two Production environment variables, both marked sensitive: `BETTER_AUTH_SECRET` (for example from `openssl rand -base64 32`) and `BETTER_AUTH_URL` (the site's address, such as `https://last-seat-chi.vercel.app`).
4. Redeploy. Production builds apply migrations over the direct URL before `next build`.

Preview deployments have no database, so they skip migrations. The site runs signed out there, the shows page says it has no database, and the rush fails.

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
  page -- "pages and server actions" --> app["Shows, checkout,<br/>tickets, dashboard"]
  app --> safe
  app --> auth["Better Auth<br/>guest accounts"]
  claim & safe & naive & auth --> db[("Postgres on Neon<br/>show, performance, seat,<br/>reservation, ticket, user")]
```

- **Booking** lives in `src/booking/`: the schema, `hold`, `checkout` and `release` in `seats.ts`, the crowd in `rush.ts`, the paced demo in `demo.ts`, and the deliberately broken version in `naive.ts`.
- **The box office** is in `src/booking/` too: the seeded schedule in `shows.ts`, holds and tickets for one buyer in `reservations.ts`, and the staff side in `staff.ts`. Buying a seat goes through the same `hold` and `checkout` as the rush.
- **Guest accounts** are in `src/auth/` and `src/lib/auth.ts`, using Better Auth's anonymous sign-in with a `parent` or `staff` role.
- **The pages** are in `src/app/`, with server actions in `actions.ts`, `booking-actions.ts` and `staff-actions.ts`, and shared pieces like the seat map in `src/components/`. The home page reads the rush stream with `src/lib/read-rush.ts` and redraws the map on each frame.
- **Each rush cleans up after itself**, even when it fails part way or the visitor leaves. A rush the host kills outright is deleted by the next one, once its 90 seconds are up.

Why it's built this way is written up in [docs/decisions](docs/decisions):

1. [Row locks that skip, never wait](docs/decisions/0001-row-locks-skip-never-wait.md)
2. [One row per seat, holds that expire by timestamp](docs/decisions/0002-one-row-per-seat.md)
3. [Limit rushes in Postgres, not in a separate store](docs/decisions/0003-limit-rushes-in-postgres.md)
4. [Test what buyers were told, and break the code to prove it](docs/decisions/0004-test-what-buyers-were-told.md)
5. [One-click guest accounts, and guest content only its author sees](docs/decisions/0005-guest-accounts-private-guest-content.md)

## How it works

- A hold takes every requested seat or none, and runs out on its own. No cleanup job is needed to free a seat.
- A request never waits for a seat someone else is taking. It is refused, and the buyer picks again. That prevents deadlocks, and keeps the crowd from blocking the buyer who is paying.
- Each buyer can have up to 6 seats per performance, counting held and bought seats across all their tabs.
- Paying twice for the same hold returns the same tickets.
- A unique constraint on tickets refuses a second sale even if the code above it is wrong.
- The three seeded shows keep themselves at least three performances ahead, on Friday and Saturday evenings and a Saturday matinee in venue time, skipping holiday weekends. New performances start partly sold, through the same `hold` and `checkout`.
- A guest's shows are only visible to that guest, since anyone can choose to be staff. Guests are deleted after a day, and their seats go back on sale.

## Known limits

- Not all 200 buyers reach the database at the same moment. The connection pool allows 40 at once in the tests and 20 on the page.
- When two buyers want the same free seats at the same instant, both can be refused and have to pick again.
- The stress test runs on one machine against local Postgres, not over the internet or on free hosting.
- Three rushes can run at once, and a fourth visitor is asked to try again. One visitor can still start rushes back to back.
- Payment is pretend. A real payment can finish after a hold runs out, which needs its own handling.
- Guest sign-in isn't rate limited, and the staff role is a label anyone can pick. Caps in the database bound what guests can create.
- Nothing is fair about who wins a seat yet. There is no waiting room or waitlist.
