"use client";

import { useAppNavigation } from "@/components/navigation";
import { HandArrowLeft } from "@/components/marketing/hand-icons";

/** Back to the dashboard: just an arrow. Refreshes so the lists are current when you land. */
export function ReturnToDashboardLink() {
  const router = useAppNavigation();

  return (
    <button
      type="button"
      aria-label="Back to all sessions"
      title="Back to all sessions"
      className="-ml-2.5 mb-2 inline-flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary"
      onClick={() => {
        router.navigate("/dashboard");
        window.setTimeout(() => router.refresh(), 0);
      }}
    >
      <HandArrowLeft size={24} />
    </button>
  );
}
