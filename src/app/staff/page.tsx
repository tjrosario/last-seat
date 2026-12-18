import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { formatPrice } from "@/booking/price.ts";
import { DEMO_SEATS } from "@/booking/labels.ts";
import { staffShows, STAFF_LIMITS } from "@/booking/staff.ts";
import { TryAs } from "@/components/account-menu";
import { AddPerformanceForm, CreateShowForm } from "@/components/staff-forms";
import { authReady } from "@/lib/auth";
import { database } from "@/lib/database";
import { getViewer } from "@/lib/viewer";
import { formatDay, formatTime } from "@/lib/when";

export const metadata: Metadata = { title: "Dashboard | Last Seat" };

export default async function StaffPage() {
  await connection();
  const viewer = await getViewer();
  if (viewer?.role !== "staff") {
    return (
      <main className="mx-auto max-w-3xl px-5 pb-16">
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-4 text-muted-foreground">Theater staff create shows, schedule performances and watch them sell here.</p>
        {authReady() ? (
          <div className="mt-6">
            <TryAs role="staff" variant="default">
              {viewer ? "Switch to theater staff" : "Try it as theater staff"}
            </TryAs>
          </div>
        ) : null}
      </main>
    );
  }

  const shows = await staffShows(database(), viewer.id);
  const now = new Date();
  return (
    <main className="mx-auto max-w-4xl px-5 pb-16">
      <h1 className="mt-4 text-4xl font-bold tracking-tight">Dashboard</h1>
      <p className="mt-3 text-muted-foreground">
        Shows you create here are only visible to you, and they&apos;re deleted with your guest account after a day. Switch to a parent to book seats in them.
      </p>

      <section aria-labelledby="new-show" className="mt-10 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 id="new-show" className="text-xl font-bold tracking-tight">
          New show
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">
          Up to {STAFF_LIMITS.shows} shows, each with up to {STAFF_LIMITS.performancesPerShow} performances of {DEMO_SEATS} seats.
        </p>
        {shows.length < STAFF_LIMITS.shows ? <CreateShowForm /> : <p className="font-semibold">That&apos;s the most shows one guest can create.</p>}
      </section>

      {shows.length === 0 ? (
        <p className="mt-10 text-muted-foreground">No shows yet. Create one above.</p>
      ) : (
        <ul className="mt-10 flex flex-col gap-6">
          {shows.map((s) => (
            <li key={s.id} className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">{s.company}</p>
                  <h2 className="mt-1 text-xl font-bold tracking-tight">{s.title}</h2>
                  <p className="mt-1 text-sm">{s.venue}</p>
                </div>
                <dl className="flex gap-6 text-right">
                  <div>
                    <dt className="text-sm text-muted-foreground">Sold</dt>
                    <dd className="text-2xl font-bold tabular-nums">{s.sold}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Revenue</dt>
                    <dd className="text-2xl font-bold tabular-nums">{formatPrice(s.sold)}</dd>
                  </div>
                </dl>
              </div>

              {s.performances.length > 0 ? (
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Performances of {s.title}</caption>
                    <thead className="text-left text-muted-foreground">
                      <tr className="border-b border-border">
                        <th scope="col" className="py-2 font-medium">
                          Performance
                        </th>
                        <th scope="col" className="py-2 pl-4 text-right font-medium">
                          Sold
                        </th>
                        <th scope="col" className="py-2 pl-4 text-right font-medium">
                          Held
                        </th>
                        <th scope="col" className="py-2 pl-4 text-right font-medium">
                          Free
                        </th>
                        <th scope="col" className="py-2 pl-4 text-right font-medium">
                          Revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {s.performances.map((p) => (
                        <tr key={p.id} className="border-b border-border last:border-0">
                          <th scope="row" className="py-2 text-left font-normal">
                            {p.startsAt > now ? (
                              <Link href={`/performances/${p.id}`} className="hover:text-primary">
                                {formatDay(p.startsAt)} at {formatTime(p.startsAt)}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground">
                                {formatDay(p.startsAt)} at {formatTime(p.startsAt)} (over)
                              </span>
                            )}
                          </th>
                          <td className="py-2 pl-4 text-right">{p.sold}</td>
                          <td className="py-2 pl-4 text-right">{p.held}</td>
                          <td className="py-2 pl-4 text-right">{p.free}</td>
                          <td className="py-2 pl-4 text-right">{formatPrice(p.sold)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-6 text-sm text-muted-foreground">No performances yet.</p>
              )}

              <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-5">
                <AddPerformanceForm slug={s.slug} title={s.title} />
                <Link href={`/shows/${s.slug}`} className="text-sm text-muted-foreground hover:text-foreground">
                  See its page →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
