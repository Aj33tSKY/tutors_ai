import type { ReactNode } from "react";

/**
 * Hand-drawn marketing icons: the lines are deliberately uneven (wandering curves, corners that do not quite close, a second
 * lighter marker pass offset a hair), like icons sketched in a notebook. They are used on the marketing sections only; the product
 * mock-ups keep the real UI icons so they still look like the product. Each takes the same `size` prop as the Lucide icons they replace.
 */
type P = { size?: number; className?: string; strokeWidth?: number };

function Sketch({ size = 24, className, strokeWidth = 1.9, paths }: P & { paths: string[] }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths.map((d) => <path key={`b${d}`} d={d} />)}
      <g opacity=".45" transform="translate(.35 .3)" strokeWidth={strokeWidth * .7}>{paths.map((d) => <path key={`s${d}`} d={d} />)}</g>
    </svg>
  );
}

export const HandCalendar = (p: P) => <Sketch {...p} paths={[
  "M3.6 6.4 C8 5.2 14 6.4 20.3 5 C21 9.6 19.6 14.9 20.4 19.8 C14.6 20.6 9 19.2 4.2 20.4 C3.5 15.8 4.6 10.8 3.6 6.4 Z",
  "M2.9 6.9 C4.6 6.5 5.4 6.4 6.6 6.2",
  "M8 2.4 C8.5 4 7.9 5.8 8.6 7.7", "M16.2 2.6 C15.7 4.3 16.4 5.6 15.8 7.5", "M3.9 10.9 C8.8 9.9 15.2 11.3 20.6 10.2",
  "M8 14 L8.7 14.8", "M12 14.2 L12.6 14.7", "M15.9 13.9 L16.5 14.6", "M8.2 17.4 L8.8 17.9", "M12.1 17.2 L12.7 17.8",
]} />;
export const HandVideo = (p: P) => <Sketch {...p} paths={[
  "M2.9 7.9 C8 6.4 11.9 8 15 6.9 C15.5 10.3 14.4 13.6 15 17.6 C10.6 18.4 6.8 16.9 3.4 18 C2.7 14.4 3.5 11.1 2.9 7.9 Z",
  "M14.6 10.7 L21.1 6.4 C21.8 10.1 20.7 14 21.3 17.7 L14.2 14.1",
]} />;
export const HandNotebook = (p: P) => <Sketch {...p} paths={[
  "M4.6 3.6 C9.4 2.9 13.2 4.3 17.3 3.4 C17.9 8.6 16.3 14.7 17.2 20.8 C12.7 21.5 8.4 19.8 4.8 21.1 C4.1 14.8 5.2 8.8 4.6 3.6 Z",
  "M8 8.5 C10.2 7.6 12.1 8.8 14.2 7.9", "M8.1 12.4 C9.9 11.5 12 12.6 14 11.8", "M8.3 16 C9.4 15.4 10.6 16.2 11.8 15.6",
  "M17.1 11.6 L21 7.5 C21.9 8.1 22.4 8.8 22.7 9.7 L18.6 13.6 L16.2 14.3 Z",
]} />;
export const HandArrowUpRight = (p: P) => <Sketch {...p} paths={[
  "M5.4 18.6 C9.4 14.2 13.2 10.8 17.9 5.7", "M8.7 5.2 C12 6.4 15.2 5.2 18.6 5.1 C17.6 8.6 18.8 11.8 18.1 15.2",
]} />;
export const HandArrowDown = (p: P) => <Sketch {...p} paths={[
  "M11.6 3.9 C12.4 9 11.2 14.3 12 19.9", "M5.6 13.1 C8.4 14.6 10.2 17.2 12.2 20.3 C14 17.4 16.2 15.2 18.9 12.8",
]} />;

/* Dashboard set: the same loose line, for navigation and cards. */
export const HandOverview = (p: P) => <Sketch {...p} paths={[
  "M3.5 4.2 C6.5 3.6 9.6 4.4 10.6 4 C10.9 6.4 10.2 8.6 10.7 10.6 C8 11.1 5.4 10.2 3.9 10.8 C3.4 8.6 3.9 6.4 3.5 4.2 Z",
  "M13.6 3.9 C16.4 4.5 18.8 3.6 20.6 4.3 C20.2 6.5 20.9 8.4 20.3 10.3 C18 10.9 15.4 10.1 13.4 10.7 C13.9 8.4 13.2 6 13.6 3.9 Z",
  "M3.8 13.5 C6.2 13.1 8.8 14 10.5 13.4 C10.9 15.6 10.1 18 10.6 20.2 C8.2 20.7 5.6 19.8 3.6 20.5 C4.1 18.2 3.3 15.6 3.8 13.5 Z",
  "M13.4 13.6 C15.8 14.2 18.4 13.2 20.7 13.7 C20.3 15.8 21 18.2 20.4 20.4 C18 19.9 15.4 20.8 13.5 20.2 C14 18 13.1 15.6 13.4 13.6 Z",
]} />;
export const HandUsers = (p: P) => <Sketch {...p} paths={[
  "M9.6 4.2 C11.6 3.8 13 5.4 12.8 7.3 C12.6 9.2 11 10.4 9.2 10 C7.4 9.6 6.6 7.7 7.2 6 C7.5 5.2 8.4 4.5 9.6 4.2 Z",
  "M3.4 19.8 C3.9 16.2 6.2 14.1 9.4 14.2 C12.6 14.3 14.8 16.4 15.2 19.9",
  "M15.6 4.6 C17.4 4.4 18.8 5.8 18.6 7.6 C18.4 9.2 17.2 10 15.8 9.9", "M17 14.4 C19.4 14.7 20.9 16.6 21.1 19.4",
]} />;
export const HandChat = (p: P) => <Sketch {...p} paths={[
  "M4.4 5.4 C8.6 4.2 15.6 4.6 19.6 5.6 C20.6 8.6 20.4 12.4 19.4 15 C16.2 15.8 12.8 15.2 10.6 16.2 C9 17.6 7.2 19 5.6 20 C5.8 18.4 5.7 17 5.2 15.6 C3.8 13 3.6 8.2 4.4 5.4 Z",
  "M8.4 9.6 C10.4 9.2 12.4 9.8 14.6 9.3", "M8.6 12.6 C9.8 12.2 11 12.7 12.2 12.3",
]} />;
export const HandClock = (p: P) => <Sketch {...p} paths={[
  "M12.2 3.4 C16.8 3.2 20.8 6.8 20.7 11.6 C20.6 16.4 16.8 20.5 12 20.4 C7.2 20.3 3.4 16.4 3.4 11.8 C3.4 7 7.4 3.5 12.2 3.4 Z",
  "M12.1 7.2 C12.3 9 11.9 10.4 12.2 12", "M12.2 12 C13.6 12.8 14.8 13.6 16 14.6",
]} />;
export const HandBank = (p: P) => <Sketch {...p} paths={[
  "M3.4 9.2 C6.6 6.8 9.4 4.8 12.2 3.4 C15 5 17.8 7 20.8 9.4 C16.2 9.9 8 9.6 3.4 9.2 Z",
  "M5.6 11.6 C5.8 14 5.4 16.2 5.7 18.4", "M10.2 11.8 C10.4 14.2 10 16.2 10.3 18.4", "M14.4 11.6 C14.6 14 14.2 16.2 14.5 18.4", "M18.6 11.8 C18.8 14 18.5 16.2 18.7 18.4",
  "M3.6 20.3 C8 19.7 15.6 20.6 20.6 20",
]} />;
export const HandLogOut = (p: P) => <Sketch {...p} paths={[
  "M10 4.2 C7.6 4.6 5.4 4 4.6 4.6 C4.2 8 4.9 12 4.4 19.4 C6.6 19.8 8.4 19.2 10.2 19.7",
  "M9.8 12.2 C13 11.6 16 12.4 20 11.9", "M16.6 8.4 C18 9.6 19.4 10.8 20.4 12 C19.2 13.2 18 14.6 16.8 15.8",
]} />;
export const HandPanelClose = (p: P) => <Sketch {...p} paths={[
  "M4.4 5.2 C9 4.4 15.4 5 19.8 4.6 C20.4 8.4 20 13.2 19.7 19 C15 19.6 8.8 18.8 4.5 19.4 C4 14.6 4.7 9.4 4.4 5.2 Z",
  "M9.6 4.8 C9.9 9 9.3 14 9.7 19.2", "M15.6 9.2 C14.6 10.3 13.7 11.2 13.2 12 C14 12.8 14.8 13.6 15.6 14.8",
]} />;
export const HandPanelOpen = (p: P) => <Sketch {...p} paths={[
  "M4.4 5.2 C9 4.4 15.4 5 19.8 4.6 C20.4 8.4 20 13.2 19.7 19 C15 19.6 8.8 18.8 4.5 19.4 C4 14.6 4.7 9.4 4.4 5.2 Z",
  "M9.6 4.8 C9.9 9 9.3 14 9.7 19.2", "M12.8 9.2 C13.8 10.3 14.7 11.2 15.4 12 C14.6 12.8 13.7 13.6 12.8 14.8",
]} />;
export const HandMenu = (p: P) => <Sketch {...p} paths={[
  "M4 6.6 C8 5.8 14 7.2 20 6.2", "M4.2 12.2 C9 11.4 15 12.8 19.8 11.8", "M4 17.8 C8.6 17 14.6 18.4 20.2 17.4",
]} />;
export const HandCalendarPlus = (p: P) => <Sketch {...p} paths={[
  "M3.6 6.4 C8 5.2 14 6.4 20.3 5 C21 9.6 19.6 14.9 20.4 19.8 C14.6 20.6 9 19.2 4.2 20.4 C3.5 15.8 4.6 10.8 3.6 6.4 Z",
  "M8 2.4 C8.5 4 7.9 5.8 8.6 7.7", "M16.2 2.6 C15.7 4.3 16.4 5.6 15.8 7.5", "M3.9 10.9 C8.8 9.9 15.2 11.3 20.6 10.2",
  "M12.1 12.8 C12.3 14.6 11.9 16 12.2 17.8", "M9.2 15.3 C11 15 13.4 15.6 15.2 15.2",
]} />;
export const HandFileText = (p: P) => <Sketch {...p} paths={[
  "M5.6 3.6 C9 3.2 12.4 3.8 14.8 3.5 C16.6 5.6 18.2 7 19.2 8.2 C19.6 11.4 19 16 19.4 20.4 C15.2 20.9 9.6 20 5.8 20.6 C5.2 15.2 6 8.6 5.6 3.6 Z",
  "M14.6 3.6 C14.9 5.6 14.5 6.8 14.9 8.4 C16.4 8.6 17.6 8.2 19.1 8.4",
  "M8.6 12.2 C10.8 11.7 13.4 12.3 15.8 11.9", "M8.7 15.8 C10.6 15.4 12.6 15.9 14.4 15.5",
]} />;
export const HandArrowRight = (p: P) => <Sketch {...p} paths={[
  "M4.2 12.3 C8.4 11.6 13.4 12.5 19.4 11.9", "M14.4 6.6 C16 8.4 17.8 10.2 19.6 12 C17.8 13.8 16.2 15.6 14.6 17.4",
]} />;
export const HandSearch = (p: P) => <Sketch {...p} paths={[
  "M10.4 4.2 C13.8 4 16.6 6.6 16.6 10 C16.6 13.4 14 16.2 10.6 16.2 C7.2 16.2 4.4 13.6 4.4 10.2 C4.4 6.8 7 4.4 10.4 4.2 Z",
  "M14.8 14.6 C16.6 16.4 18.6 18.2 20.2 20",
]} />;
export const HandChevronDown = (p: P) => <Sketch {...p} paths={["M6 9.6 C8.2 11.6 10.2 13.4 12 15.2 C13.8 13.4 15.8 11.6 18.2 9.4"]} />;
export const HandChevronLeft = (p: P) => <Sketch {...p} paths={["M14.6 5.6 C12.8 7.8 11 9.8 9.2 12 C11 14.2 12.8 16.2 14.8 18.4"]} />;
export const HandChevronRight = (p: P) => <Sketch {...p} paths={["M9.4 5.6 C11.2 7.8 13 9.8 14.8 12 C13 14.2 11.2 16.2 9.2 18.4"]} />;
