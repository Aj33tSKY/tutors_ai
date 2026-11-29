import { useMemo, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { NavigationProvider, type AppLinkProps } from "../../../src/components/navigation.js";

/**
 * Router links change the route; they do not scroll to an in-page anchor (the URL gains the hash and nothing moves). Anchors such
 * as "See what stays with you" therefore scroll here: smoothly unless the visitor prefers reduced motion, leaving the URL tidy
 * (no extra history entry) and moving keyboard focus to the section so screen readers follow.
 */
function RouterLink({ href, onClick, ...props }: AppLinkProps) {
  if (!href.startsWith("#")) return <Link to={href} onClick={onClick} {...props}/>;
  return <a href={href} {...props} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    const target = document.getElementById(decodeURIComponent(href.slice(1)));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", href);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }}/>;
}
export function WebNavigationProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const value = useMemo(() => ({ Link: RouterLink, pathname, navigate: (path: string) => { void navigate(path); }, refresh: () => { void client.invalidateQueries(); } }), [client, navigate, pathname]);
  return <NavigationProvider value={value}>{children}</NavigationProvider>;
}
