import { cn } from "cn";
import type { Snapshot } from "@/lib/snapshot";

export type Seat = Snapshot["seats"][number];

const LOOK = {
  free: "border-ink/60",
  held: "border-ink seat-held",
  sold: "border-ink bg-ink text-paper",
  twice: "border-alarm bg-alarm text-white",
};

const look = (seat: Seat) => (seat.owners > 1 ? "twice" : seat.state);

function Mark({ kind, children, className }: { kind: keyof typeof LOOK; children?: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "grid aspect-square place-items-center rounded-t-[45%] rounded-b-sm border-2 text-[0.65rem] font-bold tabular-nums motion-safe:transition-colors sm:text-sm",
        LOOK[kind],
        className,
      )}
    >
      {children}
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
  const total = (kind: keyof typeof LOOK) => seats.filter((seat) => look(seat) === kind).length;
  return (
    <div>
      <div className="mx-auto mb-6 w-4/5 rounded-b-[50%] border-2 border-t-0 border-ink pt-1 pb-3 text-center text-sm font-semibold">Stage</div>
      <div
        role="img"
        aria-label={`Seat map: ${LEGEND.map(([kind, name]) => `${total(kind)} ${name.toLowerCase()}`).join(", ")}`}
        className="grid gap-2 sm:gap-3"
      >
        {[...rows].map(([row, rowSeats]) => (
          <div key={row} className="grid grid-cols-[1rem_repeat(10,minmax(0,1fr))] items-center gap-1 sm:gap-2">
            <span className="text-sm font-semibold">{row}</span>
            {rowSeats.map((seat) => (
              <Mark key={seat.label} kind={look(seat)}>
                {seat.owners > 1 ? `×${seat.owners}` : null}
              </Mark>
            ))}
          </div>
        ))}
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {LEGEND.map(([kind, name]) => (
          <li key={kind} className="flex items-center gap-2">
            <Mark kind={kind} className="size-4 border" />
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
