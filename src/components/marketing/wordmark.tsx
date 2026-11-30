import { useId } from "react";
import { MARK_DATA as M, WORD_DATA as W } from "./logo-mark-data";

/**
 * The Hybridtutors mark: two identical pillars joined by a ribbon that grows out of the left pillar's outer edge, crosses in front,
 * and joins the right pillar's outer edge, its back strand showing through the gap. The geometry and colours are generated from
 * the approved master (brand/svg/hybridtutors-mark-violet.svg) into logo-mark-data.ts; do not redraw it by hand.
 */
const SHADOW_OFFSETS = Array.from({ length: 10 }, (_, i) => 6 + i * 4);
const TINT = M.GRADS.gt.stops[0][1];

function Gradient({ id, name }: { id: string; name: keyof typeof M.GRADS }) {
  const g = M.GRADS[name];
  return (
    <linearGradient id={`${name}-${id}`} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} gradientUnits={g.user ? "userSpaceOnUse" : undefined}>
      {g.stops.map(([offset, color, opacity]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />)}
    </linearGradient>
  );
}

export function LogoMark({ className = "size-8" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const u = (name: string) => `url(#${name}-${id})`;
  return (
    <svg viewBox={M.VIEWBOX} className={className} aria-hidden="true" fill="none">
      <defs>
        {(Object.keys(M.GRADS) as Array<keyof typeof M.GRADS>).map((name) => <Gradient key={name} id={id} name={name} />)}
        <clipPath id={`cf-${id}`}><path d={M.FRONT} /></clipPath>
        <clipPath id={`cb-${id}`}><path d={M.LEFT} /><path d={M.RIGHT} /><rect x={M.GAP.x} y="0" width={M.GAP.w} height="1000" /></clipPath>
        <clipPath id={`cs-${id}`}><path d={M.LEFT} /><path d={M.RIGHT} /></clipPath>
      </defs>
      <g clipPath={u("cb")}><path d={M.BACK} fill={u("gback")} /></g>
      <path d={M.LEFT} fill={u("gp")} /><path d={M.RIGHT} fill={u("gp")} />
      <g clipPath={u("cs")}><path d={M.LEFT} fill={u("gpb")} /><path d={M.RIGHT} fill={u("gpb")} /></g>
      <g clipPath={u("cs")}>{SHADOW_OFFSETS.map((dy) => <path key={dy} d={M.FRONT} fill={M.SHADOW} opacity=".055" transform={`translate(0 ${dy})`} />)}</g>
      <g clipPath={u("cb")}>
        <path d={M.FRONT} fill={u("gfront")} />
        <g clipPath={u("cf")}>
          <path d={M.FRONT} fill={u("gwr")} /><path d={M.FRONT} fill={u("gwl")} />
          <path d={M.LEFT} fill={u("gt")} /><path d={M.RIGHT} fill={TINT} opacity=".14" />
        </g>
      </g>
    </svg>
  );
}

/** The word "Hybridtutors" as the brand's outlined lettering (Plus Jakarta Sans ExtraBold), in the text colour of its surroundings. */
function WordmarkText({ className }: { className?: string }) {
  const top = -(W.cap + 45), height = W.cap + 45 + 215;
  return (
    <svg viewBox={`-10 ${top} ${W.width + 20} ${height}`} className={className} role="img" aria-label="Hybridtutors">
      <path d={W.d} fill="currentColor" />
    </svg>
  );
}

/** Mark plus name. The collapsed sidebar keeps just the mark: the name does not fit a 4.5rem rail. */
export function Wordmark({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-9 w-[1.7rem] shrink-0" />
      {!compact && <WordmarkText className="h-[1.1rem] w-auto" />}
    </span>
  );
}

/**
 * The one-colour logo (mark and name together) for the site header and footer: black on light, white on dark. These are the approved
 * files from brand/svg, served from public/brand. Both images are lazy, so the hidden one is never fetched.
 */
export function MonoWordmark({ className = "h-8" }: { className?: string }) {
  const drafts = ["b", "c", "d"] as const;
  return (
    <span className="mono-wordmark inline-flex">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/hybridtutors-logo-black.svg" alt="Hybridtutors" className={`${className} wm-official block w-auto dark:hidden`} loading="lazy" decoding="async" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/hybridtutors-logo-white.svg" alt="" aria-hidden="true" className={`${className} wm-official hidden w-auto dark:block`} loading="lazy" decoding="async" />
      {/* Draft logo variants (preview with ?logo=b|c|d); hidden unless chosen, so never fetched otherwise. */}
      {drafts.map((d) => (
        <span key={d} className={`wm-draft wm-draft-${d}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-src={`/brand/draft-${d}-light.svg`} alt="" className={`${className} wm-l w-auto`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-src={`/brand/draft-${d}-dark.svg`} alt="" className={`${className} wm-d w-auto`} />
        </span>
      ))}
    </span>
  );
}
