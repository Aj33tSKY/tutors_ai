import Link from "next/link";
import { HandArrowUpRight as ArrowUpRight } from "./hand-icons";
import { Button } from "@/components/ui/button";
import { Reveal } from "./reveal";

export function CtaSection() {
  return (
    <section className="landing-cta" aria-labelledby="next-lesson-title">
      <Reveal className="landing-cta__inner">
        <div className="landing-cta__card"><p className="landing-kicker">Your next chapter</p><h2 id="next-lesson-title">Let’s find your<br />next <em className="landing-hand">“I get it.”</em></h2><p>A specialist to learn with.<br />A lesson to come back to.</p><Button asChild size="lg" className="h-14 bg-[#6535db] px-8 text-base text-white hover:bg-[#4c16ca]"><Link href="/tutors">Find your tutor <ArrowUpRight size={16} /></Link></Button><small>No subscription required to get started.</small></div>
      </Reveal>
    </section>
  );
}
