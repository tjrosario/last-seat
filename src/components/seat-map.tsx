"use client";

import { cn } from "cn";
import { useState } from "react";
import type { Snapshot } from "@/lib/snapshot";

export type Seat = Snapshot["seats"][number];
export type Look = "free" | "held" | "sold" | "twice" | "picked";
type Legend = readonly (readonly [Look, string])[];

export const look = (seat: Seat, picked?: ReadonlySet<string>): Look => (picked?.has(seat.label) ? "picked" : seat.owners > 1 ? "twice" : seat.state);

export const LEGEND = [
  ["free", "Free"],
  ["held", "Held while paying"],
  ["sold", "Sold"],
  ["twice", "Sold more than once"],
] as const satisfies Legend;

/** The legend for choosing seats, where nothing is ever sold twice. */
export const PICKING_LEGEND = [
  ["free", "Free"],
  ["picked", "Your pick"],
  ["held", "Held while paying"],
  ["sold", "Sold"],
] as const satisfies Legend;

/** Free seats and your picks can be tapped; the rest are just shown. */
type Picking = { picked: ReadonlySet<string>; onPick: (label: string) => void };

export function Chair({ kind, children, className }: { kind: Look; children?: React.ReactNode; className?: string }) {
  return (
    <span data-look={kind} style={{ "--seat": `var(--seat-${kind})` } as React.CSSProperties} className={cn("chair block", className)}>
      <span className="chair-arm" />
      <span className="chair-back text-[0.55rem] font-bold text-white tabular-nums sm:text-xs">{kind === "picked" ? "✓" : children}</span>
      <span className="chair-cushion" />
      <span className="chair-arm" />
    </span>
  );
}

const describe = (seat: Seat, picked?: ReadonlySet<string>) =>
  ({ free: "Free", held: "Held while someone pays", sold: "Sold", twice: `Sold to ${seat.owners} buyers`, picked: "Your pick" })[look(seat, picked)];

const place = (label: string) => `Row ${label[0]}, seat ${Number(label.slice(1))}`;

function Block({ seats, columns, className, picking }: { seats: Seat[][]; columns: number; className?: string; picking?: Picking }) {
  return (
    <div
      className={cn("grid gap-x-[calc(var(--chair)*0.18)] gap-y-[calc(var(--chair)*0.3)]", className)}
      style={{ gridTemplateColumns: `repeat(${columns}, var(--chair))` }}
    >
      {seats.flat().map((seat) => {
        const kind = look(seat, picking?.picked);
        const chair = <Chair kind={kind}>{seat.owners > 1 ? <span className="max-sm:hidden">×{seat.owners}</span> : null}</Chair>;
        if (!picking) {
          return (
            <span key={seat.label} data-label={seat.label}>
              {chair}
            </span>
          );
        }
        const open = kind === "free" || kind === "picked";
        return (
          <button
            key={seat.label}
            type="button"
            data-label={seat.label}
            disabled={!open}
            aria-pressed={open ? kind === "picked" : undefined}
            aria-label={`${place(seat.label)}, ${describe(seat, picking.picked).toLowerCase()}`}
            onClick={() => picking.onPick(seat.label)}
            className="block cursor-pointer rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed"
          >
            {chair}
          </button>
        );
      })}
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

/** Starts a hall too wide for the screen scrolled to its middle, so both wings peek in from the sides. */
const centerOnce = (element: HTMLDivElement | null) => {
  if (element) element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
};
const CARD_HALF = 88;

/** The house seen from the back: a center block and two angled wings facing the stage. */
export function SeatMap({ seats, legend = LEGEND, picking }: { seats: Seat[]; legend?: Legend; picking?: Picking }) {
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const rows = [...Map.groupBy(seats, (seat) => seat.label[0]!)];
  const letters = rows.map(([row]) => row);
  const part = (from: number, to: number) => rows.map(([, row]) => row.slice(from, to));
  const total = (kind: Look) => seats.filter((seat) => look(seat, picking?.picked) === kind).length;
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
          {legend.map(([kind, name]) => (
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

      {/* While picking, chairs keep a tappable size on phones and the hall scrolls sideways; the top padding leaves room for the card. */}
      <div ref={picking ? centerOnce : undefined} className={cn(picking && "-mt-14 overflow-x-auto pt-20")}>
        <div
          className="house relative mt-6 w-max min-w-full"
          onPointerOver={point}
          onPointerDown={point}
          onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}
        >
          <div
            role={picking ? "group" : "img"}
            aria-label={`Seat map: ${legend.map(([kind, name]) => `${total(kind)} ${name.toLowerCase()}`).join(", ")}`}
            className={cn(
              "house-floor flex items-start justify-center gap-[calc(var(--chair)*0.5)] pb-4 sm:gap-[calc(var(--chair)*0.9)]",
              picking ? "px-[calc(var(--chair)*2.2)] [--chair:clamp(1.9rem,4.2vw,2.9rem)]" : "[--chair:clamp(1rem,4.2vw,2.9rem)]",
            )}
          >
            <Block seats={part(0, 2)} columns={2} picking={picking} className="mt-[calc(var(--chair)*0.4)] origin-top-right rotate-[24deg]" />
            <div className="flex gap-[calc(var(--chair)*0.3)]">
              <RowLetters rows={letters} />
              <Block seats={part(2, 8)} columns={6} picking={picking} />
              <RowLetters rows={letters} />
            </div>
            <Block seats={part(8, 10)} columns={2} picking={picking} className="mt-[calc(var(--chair)*0.4)] origin-top-left -rotate-[24deg]" />
          </div>

          {pointed && seat ? (
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 -translate-y-full rounded-xl bg-foreground p-3 text-background shadow-xl"
              style={{ left: pointed.x, top: pointed.y - 10 }}
            >
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-2 rounded-full" style={{ background: `var(--seat-${look(seat, picking?.picked)})` }} />
                {describe(seat, picking?.picked)}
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
    </div>
  );
}
