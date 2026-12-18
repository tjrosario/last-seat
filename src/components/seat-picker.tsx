"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type HoldRefusal, holdSeats } from "@/app/booking-actions";
import { formatPrice } from "@/booking/price.ts";
import { PICKING_LEGEND, type Seat, SeatMap } from "@/components/seat-map";
import { Button } from "@/components/ui/button";

const REFUSALS: Record<HoldRefusal, string> = {
  "signed-out": "Sign in as a guest at the top of the page to pick seats.",
  gone: "This performance isn't on sale anymore.",
  invalid: "Something about that request didn't look right. Please pick again.",
  "unknown-seat": "One of those seats doesn't exist. Please pick again.",
  limit: "That would put you over the limit per family for this performance.",
  taken: "Someone got to one of those seats first. The map is up to date now, so pick again.",
};

/** The seat map in picking mode, with what you picked, the total and the hold button. */
export function SeatPicker({ performanceId, seats, limit }: { performanceId: string; seats: Seat[]; limit: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [refusal, setRefusal] = useState<HoldRefusal | null>(null);
  const [pending, start] = useTransition();
  const full = picked.size >= limit;

  const onPick = (label: string) => {
    setRefusal(null);
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label);
      else if (next.size < limit) next.add(label);
      return next;
    });
  };

  const submit = () =>
    start(async () => {
      const reason = await holdSeats(performanceId, [...picked]);
      setRefusal(reason);
      if (reason === "taken") {
        setPicked(new Set());
        router.refresh();
      }
    });

  const chosen = [...picked].sort();
  return (
    <div className="flex flex-col gap-8">
      <SeatMap seats={seats} legend={PICKING_LEGEND} picking={{ picked, onPick }} />
      <div className="flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div aria-live="polite">
          <p className="font-semibold">
            {chosen.length === 0 ? `Pick up to ${limit} seats` : `${chosen.length} ${chosen.length === 1 ? "seat" : "seats"}: ${chosen.join(", ")}`}
          </p>
          <p className="text-sm text-muted-foreground">
            {full ? `That's the most one family can pick.` : chosen.length > 0 ? `${formatPrice(chosen.length)} total` : "Tap a free seat to pick it."}
          </p>
        </div>
        <Button size="lg" disabled={chosen.length === 0 || pending} onClick={submit}>
          {pending ? "Holding…" : "Hold these seats"}
        </Button>
      </div>
      {refusal ? (
        <p role="alert" className="font-semibold text-destructive">
          {REFUSALS[refusal]}
        </p>
      ) : null}
    </div>
  );
}
