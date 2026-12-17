import { after } from "next/server";
import { connect } from "@/booking/db.ts";
import { openDemo, runDemo } from "@/booking/demo.ts";
import { naive } from "@/booking/naive.ts";
import { checkout, hold } from "@/booking/seats.ts";
import { bookingMode } from "@/lib/snapshot";

export const maxDuration = 60;

// Leaves time to clean up before maxDuration.
const LIMIT_MS = 45_000;

// Kept across hot reloads, which would otherwise open a new pool each time.
const shared = globalThis as { rushDb?: ReturnType<typeof connect> };
const database = () => (shared.rushDb ??= connect(20)).db;

/** Runs a rush and streams the real seat map, one JSON object per line. */
export async function POST(request: Request) {
  const mode = bookingMode.safeParse(new URL(request.url).searchParams.get("mode"));
  if (!mode.success) return Response.json({ error: "mode must be safe or broken" }, { status: 400 });

  const db = database();
  const performanceId = await openDemo(db);
  if (!performanceId) return Response.json({ error: "too many rushes are running" }, { status: 429, headers: { "Retry-After": "5" } });

  const leave = new AbortController();
  const signal = AbortSignal.any([request.signal, leave.signal, AbortSignal.timeout(LIMIT_MS)]);
  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(undefined, undefined, { highWaterMark: 1_000 });
  const writer = writable.getWriter();
  writer.closed.catch(() => leave.abort());

  const work = runDemo(db, mode.data === "safe" ? { hold, checkout } : naive(), {
    performanceId,
    signal,
    onFrame: (frame) => void writer.write(encoder.encode(`${JSON.stringify(frame)}\n`)).catch(() => leave.abort()),
  }).then(
    () => writer.close(),
    (error) => {
      console.error("rush failed", error);
      return writer.abort(error);
    },
  );
  // Keeps the cleanup running even if the visitor has gone.
  after(() => work.catch(() => {}));

  return new Response(readable, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
