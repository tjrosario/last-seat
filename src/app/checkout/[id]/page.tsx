import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { giveBack, pay } from "@/app/booking-actions";
import { formatPrice } from "@/booking/price.ts";
import { getReservation } from "@/booking/reservations.ts";
import { Countdown } from "@/components/countdown";
import { Button } from "@/components/ui/button";
import { database, databaseReady } from "@/lib/database";
import { uuidOrNull } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

export const metadata: Metadata = { title: "Checkout | Last Seat" };

export default async function CheckoutPage({ params }: PageProps<"/checkout/[id]">) {
  const id = uuidOrNull((await params).id);
  const viewer = await getViewer();
  const found = id && viewer && databaseReady() ? await getReservation(database(), id) : null;
  // Someone else's reservation looks the same as one that doesn't exist.
  if (!found || found.buyerId !== viewer!.id) notFound();
  if (found.status === "confirmed") redirect(`/tickets?booked=${found.id}`);

  return (
    <main className="mx-auto max-w-xl px-5 pb-16">
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Checkout</h1>
      <div className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-sm text-muted-foreground">{found.show.company}</p>
        <p className="mt-1 text-xl font-bold tracking-tight">{found.show.title}</p>
        <p className="mt-1 text-sm">
          {formatDay(found.startsAt)} at {formatTime(found.startsAt)} · {found.show.venue}
        </p>
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
          <dt className="text-muted-foreground">Seats</dt>
          <dd>{found.seats.join(", ") || "None"}</dd>
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-semibold">{formatPrice(found.seatCount)}</dd>
        </dl>
      </div>

      {found.live ? (
        <>
          <p className="mt-6 text-lg font-semibold">
            Seats held for <Countdown msLeft={found.msLeft} />
          </p>
          <p className="mt-1 text-sm text-muted-foreground">This is a demo, so no card is needed and nothing is charged.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <form action={pay}>
              <input type="hidden" name="reservationId" value={found.id} />
              <Button type="submit" size="lg">
                Pay {formatPrice(found.seatCount)}
              </Button>
            </form>
            <form action={giveBack}>
              <input type="hidden" name="reservationId" value={found.id} />
              <Button type="submit" size="lg" variant="outline">
                Give the seats back
              </Button>
            </form>
          </div>
        </>
      ) : (
        <div role="alert" className="mt-6">
          <p className="text-lg font-semibold">
            {found.status === "released" ? "You gave these seats back." : "Your hold ran out, so the seats went back on sale."}
          </p>
          <Button asChild className="mt-4">
            <Link href={`/performances/${found.performanceId}`}>Pick seats again</Link>
          </Button>
        </div>
      )}
    </main>
  );
}
