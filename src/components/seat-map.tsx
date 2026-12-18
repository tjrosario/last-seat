import { cn } from "cn";
import type { Snapshot } from "@/lib/snapshot";

export type Seat = Snapshot["seats"][number];
type Look = "free" | "held" | "sold" | "twice";

const look = (seat: Seat): Look => (seat.owners > 1 ? "twice" : seat.state);

function Chair({ kind, children, className }: { kind: Look; children?: React.ReactNode; className?: string }) {
  return (
    <span data-look={kind} style={{ "--seat": `var(--seat-${kind})` } as React.CSSProperties} className={cn("chair block", className)}>
      <span className="chair-arm" />
      <span className="chair-back text-[0.6rem] font-bold text-white tabular-nums sm:text-xs">{children}</span>
      <span className="chair-cushion" />
      <span className="chair-arm" />
    </span>
  );
}

const LEGEND = [
  ["free", "Free"],
  ["held", "Held while paying"],
  ["sold", "Sold"],
  ["twice", "Sold more than once"],
] as const;

export function SeatMap({ seats }: { seats: Seat[] }) {
  const rows = Map.groupBy(seats, (seat) => seat.label[0]!);
  const total = (kind: Look) => seats.filter((seat) => look(seat) === kind).length;
  return (
    <div>
      <div className="relative mx-auto h-14 w-11/12">
        <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--seat-held),transparent_80%),transparent_70%)]" />
        <div className="relative grid h-10 place-items-center rounded-b-[40%] border-b-4 border-foreground/15 bg-gradient-to-b from-accent to-card text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase shadow-md">
          Stage
        </div>
      </div>
      <div className="house">
        <div
          role="img"
          aria-label={`Seat map: ${LEGEND.map(([kind, name]) => `${total(kind)} ${name.toLowerCase()}`).join(", ")}`}
          className="house-floor grid gap-1.5 rounded-xl bg-floor px-2 pt-3 pb-4 sm:gap-2.5 sm:px-4"
        >
          {[...rows].map(([row, rowSeats]) => (
            <div key={row} className="grid grid-cols-[1rem_repeat(10,minmax(0,1fr))_1rem] items-center gap-1 sm:gap-2">
              <span className="text-xs font-semibold text-muted-foreground">{row}</span>
              {rowSeats.map((seat) => (
                <Chair key={seat.label} kind={look(seat)}>
                  {seat.owners > 1 ? `×${seat.owners}` : null}
                </Chair>
              ))}
              <span className="text-right text-xs font-semibold text-muted-foreground">{row}</span>
            </div>
          ))}
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        {LEGEND.map(([kind, name]) => (
          <li key={kind} className="flex items-center gap-2">
            <Chair kind={kind} className="size-5" />
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
