import { RushPanel } from "@/components/rush-panel";

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="max-w-3xl">
        <p className="font-semibold">Last Seat</p>
        <h1 className="mt-3 font-poster text-4xl leading-[1.05] text-balance sm:text-6xl">200 parents want 40 seats.</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed">
          Tickets for the school play just went on sale. Send in the crowd and watch who gets a seat. The buyers are simulated, but the bookings are real and race
          each other in a live database.
        </p>
      </header>
      <RushPanel />
      <section className="mt-14 max-w-2xl">
        <h2 className="font-poster text-2xl">Why seats get sold twice</h2>
        <p className="mt-3 leading-relaxed">
          Simple booking code checks that a seat is free, then books it. When two people check at the same moment, both see it free and both get a ticket. Last Seat
          checks and books in a single step, so only one of them can win.
        </p>
        <p className="mt-4">
          <a className="font-semibold underline underline-offset-4" href="https://github.com/tjrosario/last-seat">
            Read the code on GitHub
          </a>
        </p>
      </section>
    </main>
  );
}
