# 1. Row locks that skip, never wait

## Context

200 buyers want 40 seats at the same moment. The usual code checks that a seat is free, then books it. Two buyers can both pass the check before either books, and both get a ticket. The fix has to hold under real concurrency, not just in a test that runs one request at a time.

## Decision

`hold` locks the requested seats with `SELECT ... FOR UPDATE SKIP LOCKED`, inside one transaction that also writes the reservation. If any requested seat is missing from the result, because it's taken or another buyer has it locked right now, the hold is refused and the buyer picks again. It never waits.

`checkout` locks the reservation first, then the buyer, then the seats, and checks that the hold hasn't run out using `clock_timestamp()`, not `now()`, which is fixed when the transaction starts.

## Alternatives

- **Plain `FOR UPDATE`.** Correct, but buyers queue behind the row lock. In the first version the whole crowd piled up behind the one buyer who was paying, and the rush stalled at the last seat.
- **A queue in front of the database.** Serializes everything, so it's simple to reason about, but it needs another service, which this project can't add at $0, and it hides the concurrency the demo is meant to show.
- **Optimistic updates with retries.** Works, but under heavy contention most attempts fail and retry, which is the same refusal with more round trips.

## Consequences

- No seat can be sold twice, and a unique constraint on tickets refuses one even if this code is wrong.
- Two buyers who want the same free seats at the same instant can both be refused. That's acceptable here: they try again within milliseconds.
- Deadlocks are still possible in principle, so the tests treat them as failures rather than assuming the lock order prevents them.
