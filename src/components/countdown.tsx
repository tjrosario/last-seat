"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Counts down a hold from the server's time left, then reloads the page so it shows the hold has run out. */
export function Countdown({ msLeft }: { msLeft: number }) {
  const router = useRouter();
  const [endsAt] = useState(() => Date.now() + msLeft);
  const [left, setLeft] = useState(msLeft);
  useEffect(() => {
    const tick = setInterval(() => {
      const next = Math.max(0, endsAt - Date.now());
      setLeft(next);
      if (next === 0) {
        clearInterval(tick);
        router.refresh();
      }
    }, 250);
    return () => clearInterval(tick);
  }, [endsAt, router]);
  const seconds = Math.ceil(left / 1000);
  return (
    <span className="tabular-nums" role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds left`}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
