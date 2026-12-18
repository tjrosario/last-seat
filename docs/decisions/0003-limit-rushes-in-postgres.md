# 3. Limit rushes in Postgres, not in a separate store

## Context

Each rush runs 200 simulated buyers against the free database. Ten at once took over a minute in testing, so the public demo needs a cap. Vercel runs several instances of the function, so an in-memory counter wouldn't hold, and the project must stay at $0 with no card on file.

## Decision

`claimDemo` takes a transaction-scoped advisory lock, deletes demo performances whose `expires_at` has passed, counts the ones still running, and creates a new one only if fewer than 3 are running. Otherwise the route answers 429 and the page says the box office is busy.

Every demo performance expires 90 seconds after it starts, longer than a rush is allowed to run (45 seconds, inside a 60-second function limit). A rush that finishes deletes its own data. One the host kills mid-way is cleared by the next claim after it expires.

## Alternatives

- **Redis (for example Upstash).** The usual tool for counters and rate limits, but it's another service and another free tier to watch, for a check that runs once per rush.
- **A cron job to clean up.** Another moving part. Sweeping on the next claim needs nothing scheduled.

## Consequences

- The cap holds across every instance, because they all share the database.
- Transaction-scoped locks and `SET LOCAL` work through Neon's pooled connections. Session-level ones wouldn't.
- The cleanup gives up after 2 seconds if it's blocked, so one stuck rush fails a single request instead of stalling every claim behind it.
- One visitor can still start rushes back to back. That's a per-visitor rate limit, which belongs at the edge rather than in the database.
