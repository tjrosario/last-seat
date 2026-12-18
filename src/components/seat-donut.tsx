"use client";

import { LEGEND, look, type Seat } from "@/components/seat-map";

const RADIUS = 42;
const AROUND = 2 * Math.PI * RADIUS;

/** A ring split by seat state, with the free seats counted in the middle. The seat map already reads these totals aloud. */
export function SeatDonut({ seats }: { seats: Seat[] }) {
  const free = seats.filter((seat) => seat.state === "free").length;
  const lengths = LEGEND.map(([kind]) => (seats.filter((seat) => look(seat) === kind).length / seats.length) * AROUND);
  const arcs = LEGEND.map(([kind], i) => ({ kind, length: lengths[i]!, start: lengths.slice(0, i).reduce((sum, n) => sum + n, 0) }));
  return (
    <div aria-hidden className="relative mx-auto size-36 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        {arcs.map(({ kind, length, start }) => (
          <circle
            key={kind}
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            strokeWidth="9"
            stroke={`var(--seat-${kind})`}
            strokeDasharray={`${length} ${AROUND - length}`}
            strokeDashoffset={-start}
            className="motion-safe:transition-all motion-safe:duration-300"
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-3xl font-bold tabular-nums">{free}</span>
        <span className="text-xs text-muted-foreground">seats left</span>
      </div>
    </div>
  );
}
