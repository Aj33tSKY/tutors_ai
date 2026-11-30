import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroVideo } from "./hero-video";

export function Hero() {
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
        <filter id="landing-wobble" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="3" result="w" /><feDisplacementMap in="SourceGraphic" in2="w" scale="1.8" /></filter>
        <filter id="landing-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="warp" /><feDisplacementMap in="SourceGraphic" in2="warp" scale="5" result="rough" /><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="9" result="speck" /><feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.1" result="holes" /><feComposite in="rough" in2="holes" operator="in" /></filter>
      </svg>
      <div className="landing-hero__photograph"><HeroVideo /></div>
      <div className="landing-shell landing-hero__layout">
        <div className="landing-hero__copy">
          <h1 id="landing-title">A little <span className="landing-hand">more</span> from every lesson.</h1>
          <p className="landing-hero__description">
            Learn one-to-one with a specialist tutor. Come back to their explanations,
            your breakthroughs, and what to practise next.
          </p>
          <div className="landing-hero__actions">
            <Button asChild size="lg"><Link href="/tutors">Find your tutor <ArrowUpRight size={16} /></Link></Button>
            <Link href="#lesson-memory" className="landing-text-link">See what stays with you <ArrowDown size={14} /></Link>
            <span className="landing-stamp" aria-hidden="true">Free first lesson<small>no subscription</small></span>
          </div>
          <p className="landing-hero__subjects">A-Level Maths, Physics, Chemistry, Biology &amp; Computing</p>
        </div>
        <div className="landing-hero__scene" aria-hidden="true" />
      </div>
    </section>
  );
}
