import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { authReady } from "@/lib/auth";
import { getViewer } from "@/lib/viewer";

/** The bar on every page: home, shows, who you are and the theme. */
export async function SiteHeader() {
  const viewer = await getViewer();
  return (
    <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 sm:py-8">
      <nav aria-label="Main" className="flex items-center gap-5">
        <Link href="/" className="font-semibold tracking-tight">
          Last Seat
        </Link>
        <Link href="/shows" className="text-sm text-muted-foreground hover:text-foreground">
          Shows
        </Link>
        {viewer ? (
          <Link href="/tickets" className="text-sm text-muted-foreground hover:text-foreground">
            My tickets
          </Link>
        ) : null}
        {viewer?.role === "staff" ? (
          <Link href="/staff" className="text-sm text-muted-foreground hover:text-foreground">
            Dashboard
          </Link>
        ) : null}
      </nav>
      <div className="flex items-center gap-2">
        {authReady() && <AccountMenu viewer={viewer} />}
        <ThemeToggle />
      </div>
    </header>
  );
}
