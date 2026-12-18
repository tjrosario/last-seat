# 4. Test what buyers were told, and break the code to prove it

## Context

A double sale can leave the database looking fine: two buyers each hold a confirmation for the same seat, but only one ticket row exists, or the second overwrote the first. A test that only checks the database can pass while families are turned away at the door.

## Decision

The rush records which buyer was told they own each seat, from what `checkout` returned, and the tests fail if any seat has more than one name. The same rush runs against the deliberately broken `naive.ts`, and the tests expect it to sell seats twice. That proves the test can see the bug at all.

For each protection, the change was checked by removing it and confirming a test fails: the buyer lock in checkout, the seat limit, `clock_timestamp()`, the rush limit, the expired-demo sweep, and the cleanup after a failed rush.

## Alternatives

- **Checking the database only.** Cheaper, and it misses the case this project exists for.
- **Trusting a green suite.** A suite that never fails when the code is wrong proves nothing.

## Consequences

- The stress tests are slower than unit tests, so the suite runs a few rounds, and `bun run rush 10` exists for longer runs.
- Concurrency tests can be flaky. When the broken version's test was, the fix went into the code, not a retry. The one retry is in the browser test for the broken mode, because a single run can get lucky and sell nothing twice.
