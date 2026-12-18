import type { Metadata } from "next";
import Link from "next/link";
import { listShows } from "@/booking/shows.ts";
import { scheduledDatabase } from "@/lib/schedule";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

export const metadata: Metadata = { title: "Shows | Last Seat" };

export default async function Shows() {
  const db = await scheduledDatabase();
  const shows = db ? await listShows(db, { viewerId: (await getViewer())?.id }) : [];
  return (
    <main className="mx-auto max-w-5xl px-5 pb-16">
      <h1 className="mt-4 text-4xl font-bold tracking-tight">What&apos;s on</h1>
      <p className="mt-3 text-lg text-muted-foreground">School and community productions with tickets on sale.</p>
      {!db && <p className="mt-10 text-muted-foreground">Shows need a database, and this preview doesn&apos;t have one.</p>}
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shows.map((s) => (
          <li key={s.slug}>
            <Link href={`/shows/${s.slug}`} className="group flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm transition-shadow hover:shadow-md">
              <p className="text-sm text-muted-foreground">{s.company}</p>
              <h2 className="mt-1 text-xl font-bold tracking-tight group-hover:text-primary">{s.title}</h2>
              <p className="mt-4 text-sm">
                Next: {formatDay(s.next)} at {formatTime(s.next)}
              </p>
              <p className="mt-auto pt-4 text-sm text-muted-foreground">
                {s.performances} {s.performances === 1 ? "performance" : "performances"} · {s.seatsLeft} seats left
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
