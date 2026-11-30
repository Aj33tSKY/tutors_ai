"use client";

import { AppLink } from "@/components/navigation";
import { HandArrowLeft } from "@/components/marketing/hand-icons";

/** The back control on every dashboard page: just an arrow, with room around it. The label is for screen readers and the tooltip. */
export function BackArrow({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <AppLink href={href} aria-label={label} title={label} className="-ml-2.5 mb-2 inline-flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary">
      <HandArrowLeft size={24} />
    </AppLink>
  );
}
