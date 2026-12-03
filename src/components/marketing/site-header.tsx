"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { MonoWordmark } from "./wordmark";

const LINKS = [
  { href: "/tutors", label: "Find a tutor" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "Safeguarding" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const isDark = mounted && resolvedTheme === "dark";

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Don't let the page scroll behind the open panel.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="pointer-events-none sticky top-0 z-50 pb-3 pt-3">
      <div className="mx-auto w-full max-w-[1480px] px-[clamp(22px,3vw,44px)]">
      <div className="pointer-events-auto flex h-14 items-center justify-between gap-6 rounded-full border border-border/70 bg-background/80 pl-6 pr-2.5 shadow-[0_10px_34px_-14px_rgba(40,24,100,.28)] backdrop-blur-xl">
        <Link href="/" className="flex shrink-0 items-center" aria-label="Hybridtutors — home">
          <MonoWordmark className="h-9" />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors duration-200 ${
                  active
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-black/[0.04] hover:text-foreground"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <Button asChild size="md" variant="ghost" data-auth-only="out">
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button asChild size="md" className="rounded-full px-5" data-auth-only="out">
            <Link href="/tutors">Find your tutor</Link>
          </Button>
          <Button asChild size="md" className="rounded-full px-5" data-auth-only="in">
            <Link href="/dashboard">My dashboard</Link>
          </Button>
        </div>

        <div className="flex items-center lg:hidden">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="flex size-10 items-center justify-center text-muted-foreground"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex size-10 items-center justify-center text-foreground"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

        {open && (
          <div
            id="mobile-nav"
            className="pointer-events-auto mt-2 overflow-hidden rounded-3xl border border-border/70 bg-background px-5 shadow-[0_18px_50px_-20px_rgba(40,24,100,.35)] lg:hidden"
          >
            <nav aria-label="Primary" className="flex flex-col py-2">
              {LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="border-b border-border/70 py-4 font-heading text-2xl font-semibold text-foreground last:border-b-0"
                >
                  {link.label}
                </Link>
              ))}
              <div className="flex flex-col gap-2 py-5">
                <Button asChild size="lg" variant="outline" data-auth-only="out">
                  <Link href="/sign-in" onClick={() => setOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild size="lg" data-auth-only="out">
                  <Link href="/tutors" onClick={() => setOpen(false)}>
                    Find your tutor
                  </Link>
                </Button>
                <Button asChild size="lg" data-auth-only="in">
                  <Link href="/dashboard" onClick={() => setOpen(false)}>
                    My dashboard
                  </Link>
                </Button>
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
