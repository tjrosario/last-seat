"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

// The `dark` class on <html> is the source of truth; this re-renders whenever it changes.
const watch = (changed: () => void) => {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
};
const isDark = () => document.documentElement.classList.contains("dark");

/** Flips the theme and remembers it where storage is allowed. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(watch, isDark, () => false);
  const flip = () => {
    const next = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Storage is blocked, so the choice lasts until reload.
    }
  };
  return (
    <Button variant="ghost" size="icon" aria-label="Dark theme" aria-pressed={dark} onClick={flip}>
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}
