import { open } from "./db.ts";
import { rush } from "./rush.ts";
import { checkout, hold } from "./seats.ts";

const rounds = Number(process.argv[2] ?? 1);
const { db, close } = await open();
let soldTwice = 0;
for (let round = 1; round <= rounds; round++) {
  const result = await rush(db, { hold, checkout });
  soldTwice += result.soldTwice.length;
  console.log(
    `round ${round}: ${result.sold}/${result.map.length} sold, ${result.soldTwice.length} sold twice, ` +
      `${result.bought} bought, ${result.abandoned} walked away, ${result.missed} missed out, ${result.lostRaces} lost races, ${result.ms}ms`,
  );
}
await close();
process.exitCode = soldTwice ? 1 : 0;
