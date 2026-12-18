import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getPerformance, liveHold } from "@/booking/reservations.ts";
import { SEAT_LIMIT, seatMap } from "@/booking/seats.ts";
import { SignInPrompt } from "@/components/account-menu";
import { SeatMap, PICKING_LEGEND } from "@/components/seat-map";
import { SeatPicker } from "@/components/seat-picker";
import { FreshOnReturn } from "@/components/fresh-on-return";
import { Button } from "@/components/ui/button";
import { uuidOrNull } from "@/booking/ids.ts";
import { scheduledDatabase } from "@/lib/schedule";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

const findPerformance = cache(async (raw: string) => {
  const id = uuidOrNull(raw);
  const db = await scheduledDatabase();
  return id && db ? getPerformance(db, id, { viewerId: (await getViewer())?.id }) : null;
});

export async function generateMetadata({ params }: PageProps<"/performances/[id]">): Promise<Metadata> {
  const found = await findPerformance((await params).id);
  return { title: found ? `Seats for ${found.show.title} | Last Seat` : "Performance not found | Last Seat" };
}

export default async function PerformancePage({ params }: PageProps<"/performances/[id]">) {
  const found = await findPerformance((await params).id);
  if (!found) notFound();
  const db = (await scheduledDatabase())!;
  const [viewer, states] = await Promise.all([getViewer(), seatMap(db, found.id)]);
  const seats = states.map((s) => ({ ...s, owners: s.state === "free" ? 0 : 1 }));
  const holding = viewer ? await liveHold(db, found.id, viewer.id) : null;

  return (
    <main className="mx-auto max-w-5xl px-5 pb-16">
      <FreshOnReturn render={crypto.randomUUID()} />
      <Link href={`/shows/${found.show.slug}`} className="text-sm text-muted-foreground hover:text-foreground">
        ← {found.show.title}
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{found.show.title}</h1>
      <p className="mt-2 text-muted-foreground">
        {formatDay(found.startsAt)} at {formatTime(found.startsAt)} · {found.show.venue}
      </p>

      {holding ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-accent p-4">
          <p className="text-sm">You&apos;re holding {holding.seats.join(", ")} for this performance.</p>
          <Button asChild size="sm">
            <Link href={`/checkout/${holding.id}`}>Finish paying</Link>
          </Button>
        </div>
      ) : null}

      <section aria-label="Choose seats" className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-10">
        {viewer ? (
          <SeatPicker performanceId={found.id} seats={seats} limit={SEAT_LIMIT} />
        ) : (
          <div className="flex flex-col gap-8">
            <SeatMap seats={seats} legend={PICKING_LEGEND} />
            <SignInPrompt className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
              Sign in as a guest parent to pick seats. It takes one click and needs no email.
            </SignInPrompt>
          </div>
        )}
      </section>
    </main>
  );
}
