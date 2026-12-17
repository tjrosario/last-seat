import { z } from "zod";

export const bookingMode = z.enum(["safe", "broken"]);
export type BookingMode = z.infer<typeof bookingMode>;

/** One line of the rush stream. The last one has `done` set. */
export const snapshot = z.object({
  seats: z.array(z.object({ label: z.string(), state: z.enum(["free", "held", "sold"]), owners: z.number() })),
  bought: z.number(),
  abandoned: z.number(),
  missed: z.number(),
  lostRaces: z.number(),
  ms: z.number(),
  done: z.boolean(),
});
export type Snapshot = z.infer<typeof snapshot>;
