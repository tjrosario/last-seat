import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getShow } from "@/booking/shows.ts";
import { Button } from "@/components/ui/button";
import { scheduledDatabase } from "@/lib/schedule";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

/** Null when there is no such show, or no database to look in. */
const findShow = cache(async (slug: string) => {
  const db = await scheduledDatabase();
  return db ? getShow(db, slug, { viewerId: (await getViewer())?.id }) : null;
});

export async function generateMetadata({ params }: PageProps<"/shows/[slug]">): Promise<Metadata> {
  const found = await findShow((await params).slug);
  return { title: found ? `${found.title} | Last Seat` : "Show not found | Last Seat" };
}

export default async function ShowPage({ params }: PageProps<"/shows/[slug]">) {
  const found = await findShow((await params).slug);
  if (!found) notFound();
  return (
    <main className="mx-auto max-w-3xl px-5 pb-16">
      <Link href="/shows" className="text-sm text-muted-foreground hover:text-foreground">
        ← All shows
      </Link>
      <p className="mt-6 text-sm text-muted-foreground">{found.company}</p>
      <h1 className="mt-1 text-4xl font-bold tracking-tight text-balance">{found.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{found.blurb}</p>
      <p className="mt-2 text-sm">{found.venue}</p>

      <h2 className="mt-10 text-xl font-bold tracking-tight">Performances</h2>
      {found.performances.length === 0 ? (
        <p className="mt-3 text-muted-foreground">No performances are scheduled right now.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
          {found.performances.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="font-semibold">{formatDay(p.startsAt)}</p>
                <p className="text-sm text-muted-foreground">{formatTime(p.startsAt)}</p>
              </div>
              <div className="flex items-center gap-4">
                <p className="text-sm text-muted-foreground">{p.seatsLeft === 0 ? "Sold out" : `${p.seatsLeft} of ${p.seats} seats left`}</p>
                {p.seatsLeft > 0 ? (
                  <Button asChild size="sm">
                    <Link href={`/performances/${p.id}`}>Choose seats</Link>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
