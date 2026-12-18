"use client";

import { cn } from "cn";
import { useState } from "react";
import type { Snapshot } from "@/lib/snapshot";

export type Seat = Snapshot["seats"][number];
export type Look = "free" | "held" | "sold" | "twice";

export const look = (seat: Seat): Look => (seat.owners > 1 ? "twice" : seat.state);

export const LEGEND = [
  ["free", "Free"],
  ["held", "Held while paying"],
  ["sold", "Sold"],
  ["twice", "Sold more than once"],
] as const;

export function Chair({ kind, children, className }: { kind: Look; children?: React.ReactNode; className?: string }) {
  return (
    <span data-look={kind} style={{ "--seat": `var(--seat-${kind})` } as React.CSSProperties} className={cn("chair block", className)}>
      <span className="chair-arm" />
      <span className="chair-back text-[0.55rem] font-bold text-white tabular-nums sm:text-xs">{children}</span>
      <span className="chair-cushion" />
      <span className="chair-arm" />
    </span>
  );
}

const describe = (seat: Seat) =>
  ({ free: "Free", held: "Held while someone pays", sold: "Sold", twice: `Sold to ${seat.owners} buyers` })[look(seat)];

function Block({ seats, columns, className }: { seats: Seat[][]; columns: number; className?: string }) {
  return (
    <div className={cn("grid gap-x-[calc(var(--chair)*0.18)] gap-y-[calc(var(--chair)*0.3)]", className)} style={{ gridTemplateColumns: `repeat(${columns}, var(--chair))` }}>
      {seats.flat().map((seat) => (
        <span key={seat.label} data-label={seat.label}>
          <Chair kind={look(seat)}>{seat.owners > 1 ? <span className="max-sm:hidden">×{seat.owners}</span> : null}</Chair>
        </span>
      ))}
    </div>
  );
}

function RowLetters({ rows }: { rows: string[] }) {
  return (
    <div className="grid gap-y-[calc(var(--chair)*0.3)] text-[0.65rem] font-semibold text-muted-foreground">
      {rows.map((row) => (
        <span key={row} className="grid h-(--chair) place-items-center">
          {row}
        </span>
      ))}
    </div>
  );
}

type Pointed = { label: string; x: number; y: number };
const CARD_HALF = 88;

/** The house seen from the back: a center block and two angled wings facing the stage. */
export function SeatMap({ seats }: { seats: Seat[] }) {
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const rows = [...Map.groupBy(seats, (seat) => seat.label[0]!)];
  const letters = rows.map(([row]) => row);
  const part = (from: number, to: number) => rows.map(([, row]) => row.slice(from, to));
  const total = (kind: Look) => seats.filter((seat) => look(seat) === kind).length;
  const seat = pointed && seats.find((s) => s.label === pointed.label);

  // Places the card above the chair under the pointer, measured on screen so it follows the tilt and the wings' angle.
  const point = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-label]");
    if (!target) return setPointed(null);
    const box = event.currentTarget.getBoundingClientRect();
    const chair = target.getBoundingClientRect();
    // Kept inside the house, so the card for an outer wing seat stays on screen.
    const x = Math.min(Math.max(chair.left + chair.width / 2 - box.left, CARD_HALF), box.width - CARD_HALF);
    setPointed({ label: target.dataset.label!, x, y: chair.top - box.top });
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-semibold">Main hall</p>
          <p className="text-sm text-muted-foreground">
            {seats.length} seats in {rows.length} rows
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground shadow-sm">
          {LEGEND.map(([kind, name]) => (
            <li key={kind} className="flex items-center gap-1.5">
              <Chair kind={kind} className="size-4" />
              {name}
            </li>
          ))}
        </ul>
      </div>

      <svg viewBox="0 0 400 70" aria-hidden className="mx-auto mt-6 w-3/4 overflow-visible text-muted-foreground/40">
        <path d="M8 0 V14 L120 62 H280 L392 14 V0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <text x="200" y="42" textAnchor="middle" className="fill-muted-foreground text-[22px] font-bold tracking-[0.3em]">
          STAGE
        </text>
      </svg>

      <div className="house relative mt-6" onPointerOver={point} onPointerDown={point} onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}>
        <div
          role="img"
          aria-label={`Seat map: ${LEGEND.map(([kind, name]) => `${total(kind)} ${name.toLowerCase()}`).join(", ")}`}
          className="house-floor flex items-start justify-center gap-[calc(var(--chair)*0.5)] pb-4 [--chair:clamp(1rem,4.2vw,2.9rem)] sm:gap-[calc(var(--chair)*0.9)]"
        >
          <Block seats={part(0, 2)} columns={2} className="mt-[calc(var(--chair)*0.4)] origin-top-right rotate-[24deg]" />
          <div className="flex gap-[calc(var(--chair)*0.3)]">
            <RowLetters rows={letters} />
            <Block seats={part(2, 8)} columns={6} />
            <RowLetters rows={letters} />
          </div>
          <Block seats={part(8, 10)} columns={2} className="mt-[calc(var(--chair)*0.4)] origin-top-left -rotate-[24deg]" />
        </div>

        {pointed && seat ? (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 -translate-y-full rounded-xl bg-foreground p-3 text-background shadow-xl"
            style={{ left: pointed.x, top: pointed.y - 10 }}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="size-2 rounded-full" style={{ background: `var(--seat-${look(seat)})` }} />
              {describe(seat)}
            </p>
            <p className="mt-2 flex justify-between border-t border-background/15 pt-2 text-xs text-background/70">
              <span>
                Row <b className="text-background">{seat.label[0]}</b>
              </span>
              <span>
                Seat <b className="text-background">{Number(seat.label.slice(1))}</b>
              </span>
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
