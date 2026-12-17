# Last Seat

Ticketing for school plays and community theaters, built so that no seat is ever sold twice.

This is Phase 0: the booking logic and a stress test, with no website yet. It proves the hard part before anything is built around it.

## Run it

Needs Node 24 or later, [Bun](https://bun.sh) and Docker.

```sh
bun install
bun run db:up
bun run rush 10
bun run test
```

`rush` sends 200 simulated buyers after 40 seats at once, for the given number of rounds. Some walk away without paying. It counts what buyers were told, so it catches a double sale even if the database looks fine.

## How it works

- A hold takes every requested seat or none, and runs out on its own. No cleanup job is needed to free a seat.
- A request never waits for a seat someone else is taking. It is refused, and the buyer picks again. That prevents deadlocks, and keeps the crowd from blocking the buyer who is paying.
- Each buyer can have up to 6 seats per performance, counting held and bought seats across all their tabs.
- Paying twice for the same hold returns the same tickets.
- A unique constraint on tickets refuses a second sale even if the code above it is wrong.

## Known limits

- Up to 40 of the 200 buyers' requests reach the database at the same moment, which is the size of the connection pool.
- When two buyers want the same free seats at the same instant, both can be refused and have to pick again.
- The stress test runs on one machine against local Postgres, not over the internet or on free hosting.
- No payments yet. A real payment can finish after a hold runs out, which needs its own handling.
- Nothing is fair about who wins a seat yet. There is no waiting room or waitlist.
