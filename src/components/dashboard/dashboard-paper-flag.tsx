"use client";

import { useEffect } from "react";

/** Marks <html> while a dashboard page is open, so the paper styles also reach dialogs, sheets and menus, which render outside the dashboard's own wrapper. */
export function DashboardPaperFlag() {
  useEffect(() => {
    document.documentElement.classList.add("in-dashboard");
    return () => document.documentElement.classList.remove("in-dashboard");
  }, []);
  return null;
}
