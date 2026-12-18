import { signOut, tryAs } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { authReady } from "@/lib/auth";
import type { Viewer } from "@/lib/viewer";

const LABELS = { parent: "a parent", staff: "theater staff" } as const;

/** A one-click guest sign-in button for a role. */
export function TryAs({ role, children, variant = "outline" }: { role: keyof typeof LABELS; children: React.ReactNode; variant?: "default" | "outline" | "ghost" }) {
  return (
    <form action={tryAs}>
      <input type="hidden" name="role" value={role} />
      <Button type="submit" size="sm" variant={variant}>
        {children}
      </Button>
    </form>
  );
}

/** Guest sign-in for each role, or who you are and how to switch or leave. */
export function AccountMenu({ viewer }: { viewer: Viewer | null }) {
  if (!viewer) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden text-sm text-muted-foreground sm:inline">Try it as</span>
        <TryAs role="parent">A parent</TryAs>
        <TryAs role="staff">Theater staff</TryAs>
      </div>
    );
  }
  const other = viewer.role === "parent" ? "staff" : "parent";
  return (
    <div className="flex items-center gap-2">
      <span className="rounded-full bg-accent px-3 py-1 text-sm font-medium">{viewer.name}</span>
      <TryAs role={other} variant="ghost">
        Switch to {LABELS[other]}
      </TryAs>
      <form action={signOut}>
        <Button type="submit" size="sm" variant="ghost">
          Sign out
        </Button>
      </form>
    </div>
  );
}

/** Why to sign in, with a guest parent button wherever sign-in is set up. */
export function SignInPrompt({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="font-semibold">{children}</p>
      {authReady() ? (
        <TryAs role="parent" variant="default">
          Try it as a parent
        </TryAs>
      ) : null}
    </div>
  );
}
