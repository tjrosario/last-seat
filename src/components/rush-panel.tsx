"use client";

import { useEffect, useRef, useState } from "react";
import { DEMO_SEATS, seatLabels } from "@/booking/labels.ts";
import { SeatMap } from "@/components/seat-map";
import { Button } from "@/components/ui/button";
import { Busy, readRush } from "@/lib/read-rush";
import type { BookingMode, Snapshot } from "@/lib/snapshot";

const EMPTY: Snapshot = {
  seats: seatLabels(DEMO_SEATS).map((label) => ({ label, state: "free", owners: 0 })),
  bought: 0,
  abandoned: 0,
  missed: 0,
  lostRaces: 0,
  ms: 0,
  done: false,
};

function verdict(mode: BookingMode, { seats, ms }: Snapshot) {
  const twice = seats.filter((seat) => seat.owners > 1).length;
  if (twice > 0) return `${twice} ${twice === 1 ? "seat was" : "seats were"} sold more than once. Those families find out at the door.`;
  const sold = seats.filter((seat) => seat.state === "sold").length;
  if (mode === "broken") return `${sold} seats sold, and it got lucky this time. Run it again.`;
  return `${sold} seats sold in ${(ms / 1000).toFixed(1)} seconds. Nobody has to share.`;
}

export function RushPanel() {
  const [mode, setMode] = useState<BookingMode>("safe");
  const [view, setView] = useState(EMPTY);
  const [status, setStatus] = useState<"idle" | "running" | "done" | "failed" | "busy">("idle");
  const current = useRef<AbortController>(null);
  useEffect(() => () => current.current?.abort(), []);

  const send = async (next: BookingMode) => {
    if (status === "running") return;
    current.current?.abort();
    const run = (current.current = new AbortController());
    setMode(next);
    setView(EMPTY);
    setStatus("running");
    try {
      let last = EMPTY;
      for await (const line of readRush(next, run.signal)) setView((last = line));
      if (!run.signal.aborted) setStatus(last.done ? "done" : "failed");
    } catch (error) {
      if (!run.signal.aborted) setStatus(error instanceof Busy ? "busy" : "failed");
    }
  };

  const running = status === "running";
  const counts = [
    ["Got seats", view.bought],
    ["Times beaten to a seat", view.lostRaces],
    ["Left without paying", view.abandoned],
    ["Went home empty-handed", view.missed],
  ] as const;

  return (
    <section aria-label="Ticket rush" className="mt-10 grid gap-8 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8 lg:grid-cols-[1.7fr_1fr]">
      <SeatMap seats={view.seats} />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Button size="lg" aria-disabled={running} onClick={() => send("safe")}>
            Send 200 buyers
          </Button>
          <Button size="lg" variant="outline" aria-disabled={running} onClick={() => send("broken")}>
            Try it with the usual bug
          </Button>
        </div>
        <p role="status" className="min-h-14 text-lg leading-snug font-semibold">
          {status === "idle" && "The box office is about to open."}
          {running && (mode === "safe" ? "Selling with Last Seat…" : "Selling with check, then book…")}
          {status === "done" && verdict(mode, view)}
          {status === "failed" && "The rush stopped early. Please try again."}
          {status === "busy" && "The box office is busy with other visitors. Try again in a moment."}
        </p>
        <dl className="border-t border-border">
          {counts.map(([name, value]) => (
            <div key={name} className="flex items-baseline justify-between border-b border-border py-2">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
