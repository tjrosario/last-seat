import { AccountMenu } from "@/components/account-menu";
import { RushPanel } from "@/components/rush-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { authReady } from "@/lib/auth";
import { getViewer } from "@/lib/viewer";

export default async function Home() {
  const viewer = await getViewer();
  return (
    <main className="mx-auto max-w-5xl px-5 py-6 sm:py-8">
      <div className="mb-10 flex items-center justify-between">
        <p className="font-semibold tracking-tight">Last Seat</p>
        <div className="flex items-center gap-2">
          {authReady() && <AccountMenu viewer={viewer} />}
          <ThemeToggle />
        </div>
      </div>
      <header className="max-w-3xl">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">200 parents want 40 seats.</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
          Tickets for the school play just went on sale. Send in the crowd and watch who gets a seat. The buyers are simulated, but the bookings are real and race
          each other in a live database.
        </p>
      </header>
      <RushPanel />
      <section className="mt-14 max-w-2xl">
        <h2 className="text-2xl font-bold tracking-tight">Why seats get sold twice</h2>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Simple booking code checks that a seat is free, then books it. When two people check at the same moment, both see it free and both get a ticket. Last Seat
          checks and books in a single step, so only one of them can win.
        </p>
        <p className="mt-4">
          <a className="font-semibold text-primary underline underline-offset-4" href="https://github.com/tjrosario/last-seat">
            Read the code on GitHub
          </a>
        </p>
      </section>
    </main>
  );
}
