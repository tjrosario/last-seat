import type { Metadata } from "next";
import Link from "next/link";
import { myTickets } from "@/booking/reservations.ts";
import { TryAs } from "@/components/account-menu";
import { Button } from "@/components/ui/button";
import { database, databaseReady } from "@/lib/database";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

export const metadata: Metadata = { title: "My tickets | Last Seat" };

export default async function TicketsPage({ searchParams }: PageProps<"/tickets">) {
  const viewer = await getViewer();
  const { booked } = await searchParams;
  const tickets = viewer && databaseReady() ? await myTickets(database(), viewer.id) : [];

  return (
    <main className="mx-auto max-w-3xl px-5 pb-16">
      <h1 className="mt-4 text-4xl font-bold tracking-tight">My tickets</h1>
      {!viewer ? (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <p className="text-muted-foreground">Sign in as a guest parent to book seats and see them here.</p>
          <TryAs role="parent" variant="default">
            Try it as a parent
          </TryAs>
        </div>
      ) : tickets.length === 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <p className="text-muted-foreground">No tickets yet.</p>
          <Button asChild>
            <Link href="/shows">Find a show</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {tickets.map((t) => (
            <li
              key={t.reservationId}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm"
              aria-current={t.reservationId === booked ? "true" : undefined}
            >
              {t.reservationId === booked ? <p className="mb-3 text-sm font-semibold text-primary">Booked. Enjoy the show!</p> : null}
              <p className="text-sm text-muted-foreground">{t.show.company}</p>
              <Link href={`/shows/${t.show.slug}`} className="mt-1 block text-xl font-bold tracking-tight hover:text-primary">
                {t.show.title}
              </Link>
              <p className="mt-1 text-sm">
                {formatDay(t.startsAt)} at {formatTime(t.startsAt)} · {t.show.venue}
              </p>
              <p className="mt-4 flex flex-wrap gap-2">
                {t.seats.map((label) => (
                  <span key={label} className="rounded-md bg-accent px-2.5 py-1 font-mono text-sm font-semibold">
                    {label}
                  </span>
                ))}
              </p>
              <p className="mt-4 font-mono text-xs text-muted-foreground">Booking {t.reservationId.slice(0, 8).toUpperCase()}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
