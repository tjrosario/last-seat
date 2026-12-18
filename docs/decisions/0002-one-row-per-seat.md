# 2. One row per seat, holds that expire by timestamp

## Context

A seat is free, held while someone pays, or sold. Holds have to run out if the buyer walks away, and the state has to be cheap to read 8 times a second for the live map.

## Decision

Each performance gets one `seat` row per seat. Its state comes from two columns:

- **Free:** no `reservation_id`, or a `held_until` in the past.
- **Held:** a `reservation_id` and a `held_until` in the future.
- **Sold:** a `reservation_id` and no `held_until`.

A check constraint keeps `held_until` from existing without a reservation. Tickets are append-only, one per seat.

## Alternatives

- **A row per reservation, with seats as an array.** Finding free seats means scanning every reservation, and locking one seat means locking a whole group.
- **A background job that frees expired holds.** One more moving part that can fall behind. Reading `held_until` against the clock frees a seat the instant its hold runs out, with nothing to schedule.

## Consequences

- Locking a seat is locking one row, which is what makes [decision 1](0001-row-locks-skip-never-wait.md) work.
- Expired holds stay in the table until someone takes the seat. Every query has to treat them as free, which is why the "available" condition lives in one place in `seats.ts`.
- A buyer's seat limit (6 per performance) counts held and sold seats together, under a per-buyer advisory lock, so several tabs can't add up to more.
