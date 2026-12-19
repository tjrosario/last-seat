# 5. One-click guest accounts, and guest content only its author sees

## Context

The demo should let a recruiter or a curious parent try both sides of the box office in seconds: book seats as a parent, then create a show as theater staff. Asking for an email or a password would stop most of them. But the site is public and free, so anything a visitor types could be shown to every other visitor, and anything they create costs storage on a 0.5 GB database.

## Decision

"Try it as a parent" and "Try it as theater staff" each sign in an anonymous [Better Auth](https://www.better-auth.com) user with that role. Switching roles keeps the same user, so the staff guest who creates a show can switch to a parent and book seats in it.

The role is a label, not a permission. Anyone can pick staff with one click, so nothing a guest creates is shown to anyone else: `visibleTo` lets seeded shows through for everyone and a guest's own shows through only for that guest, and every show, performance and hold lookup goes through it.

Guests are deleted 24 hours after they sign in, the next time anyone signs in. Their sessions, shows, performances and seats go with them through cascading foreign keys. Their bookings point at the buyer by id with no foreign key, so the sweep frees those seats and deletes the reservations itself.

Creating content is capped in the database: 5 shows per guest and 300 across all guests, under one advisory lock, and 12 performances per show, with the show row locked while one is added.

## Alternatives

- **Email sign-up.** The real product would need it, but it adds a mail provider and a step most visitors won't take.
- **Shared demo accounts.** One "parent" and one "staff" login for everyone. Visitors would see each other's bookings and edits, and one person could wreck the demo for the rest.
- **Moderating guest content.** Showing guest shows publicly and filtering them would need a review step or a word list, and still invites abuse. Keeping them private needs neither.

## Consequences

- No personal data is collected, and nothing a guest types reaches another visitor.
- Storage for guest content is bounded at roughly 45 MB, whatever the traffic.
- If 300 guest shows exist at once, new ones are refused until the sweep clears old guests.
- Creating guests isn't rate limited. A script can create many accounts, each with its own 6-seat limit, though swept guests give their seats back within a day. A per-visitor limit belongs at the edge.
- Any real permission check, such as editing a show, has to compare owners, never trust the role.
