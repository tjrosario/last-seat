import { setTimeout as sleep } from "node:timers/promises";
import { connect } from "@/booking/db.ts";
import { naive } from "@/booking/naive.ts";
import { type Progress, rush } from "@/booking/rush.ts";
import { checkout, deletePerformance, hold, seatMap } from "@/booking/seats.ts";
import { bookingMode, type Snapshot } from "@/lib/snapshot";

export const maxDuration = 60;

const FRAME_MS = 120;
const PACE = { arriveMs: 1_500, payMs: 1_500, holdMs: 2_500 };

// Kept across hot reloads, which would otherwise open a new pool each time.
const shared = globalThis as { rushDb?: ReturnType<typeof connect> };
const database = () => (shared.rushDb ??= connect(20)).db;

/** Runs a rush and streams the real seat map, one JSON object per line. */
export async function POST(request: Request) {
  const mode = bookingMode.safeParse(new URL(request.url).searchParams.get("mode"));
  if (!mode.success) return Response.json({ error: "mode must be safe or broken" }, { status: 400 });

  const db = database();
  const leave = new AbortController();
  request.signal.addEventListener("abort", () => leave.abort());
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let progress: Progress | undefined;
      const started = Date.now();
      const send = async (done: boolean) => {
        if (!progress || leave.signal.aborted) return;
        const { performanceId, told, bought, abandoned, missed, lostRaces } = progress;
        const seats = (await seatMap(db, performanceId)).map((s) => ({ ...s, owners: told.get(s.label)?.length ?? 0 }));
        const line: Snapshot = { seats, bought, abandoned, missed, lostRaces, ms: Date.now() - started, done };
        if (!leave.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      try {
        let running = true;
        const finished = rush(db, mode.data === "safe" ? { hold, checkout } : naive(), {
          ...PACE,
          signal: leave.signal,
          onStart: (started) => (progress = started),
        }).finally(() => (running = false));
        // Reported by the await below; this only stops an early failure from counting as unhandled.
        finished.catch(() => {});
        while (running && !leave.signal.aborted) {
          await send(false);
          await sleep(FRAME_MS);
        }
        await finished;
        await send(true);
        if (!leave.signal.aborted) controller.close();
      } catch (error) {
        console.error("rush failed", error);
        leave.abort();
        controller.error(error);
      } finally {
        if (progress) await deletePerformance(db, progress.performanceId).catch((error) => console.error("cleanup failed", error));
      }
    },
    cancel: () => leave.abort(),
  });

  return new Response(body, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
