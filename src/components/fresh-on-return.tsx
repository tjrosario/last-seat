"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// Ids of the server renders this tab has shown.
const seen = new Set<string>();

/** Reloads a page that Back or Forward restored from the router's cache, so holds and seats aren't shown as they were. */
export function FreshOnReturn({ render }: { render: string }) {
  const router = useRouter();
  // Strict Mode runs the effect twice on the same instance, which keeps its refs; that second run isn't a return.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    // A render is seen once when it arrives; seeing it again means the page came back from the cache.
    if (seen.has(render)) router.refresh();
    else seen.add(render);
  }, [render, router]);
  return null;
}
