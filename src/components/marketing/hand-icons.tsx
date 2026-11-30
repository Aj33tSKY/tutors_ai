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
