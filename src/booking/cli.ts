import { open } from "./migrate.ts";
import { rush } from "./rush.ts";
import { checkout, hold } from "./seats.ts";

const rounds = Number(process.argv[2] ?? 1);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Usage: node src/cli.ts [rounds]");
const { db, close } = await open();
let failed = false;
for (let round = 1; round <= rounds; round++) {
  const result = await rush(db, { hold, checkout });
  failed ||= result.soldTwice.length > 0 || result.sold !== result.map.length || result.told.size !== result.sold;
  console.log(
    `round ${round}: ${result.sold}/${result.map.length} sold, ${result.soldTwice.length} sold twice, ` +
      `${result.bought} bought, ${result.abandoned} walked away, ${result.missed} missed out, ${result.lostRaces} lost races, ${result.ms}ms`,
  );
}
await close();
process.exitCode = failed ? 1 : 0;
