import { type BookingMode, snapshot } from "./snapshot";

/** Thrown when too many rushes are already running. */
export class Busy extends Error {}

/** Starts a rush and yields each snapshot as it arrives. */
export async function* readRush(mode: BookingMode, signal: AbortSignal) {
  const response = await fetch(`/api/rush?mode=${mode}`, { method: "POST", signal });
  if (response.status === 429) throw new Busy();
  if (!response.ok || !response.body) throw new Error(`Rush failed with status ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) yield snapshot.parse(JSON.parse(line));
  }
}
