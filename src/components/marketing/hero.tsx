import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroVideo } from "./hero-video";

export function Hero() {
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-hero__photograph"><HeroVideo /></div>
      <div className="landing-shell landing-hero__layout">
        <div className="landing-hero__copy">
          <h1 id="landing-title">A little <span>more</span> from every lesson.</h1>
          <p className="landing-hero__description">
            Learn one-to-one with a specialist tutor. Come back to their explanations,
            your breakthroughs, and what to practise next.
          </p>
          <div className="landing-hero__actions">
            <Button asChild size="lg"><Link href="/tutors">Find your tutor <ArrowUpRight size={16} /></Link></Button>
            <Link href="#lesson-memory" className="landing-text-link">See what stays with you <ArrowDown size={14} /></Link>
          </div>
          <p className="landing-hero__subjects">A-Level Maths, Physics, Chemistry, Biology &amp; Computing</p>
        </div>
        <div className="landing-hero__scene" aria-hidden="true" />
      </div>
    </section>
  );
}
