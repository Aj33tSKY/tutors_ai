import { useEffect } from "react";
import { Hero } from "../../../src/components/marketing/hero.js";
import { LessonDemo } from "../../../src/components/marketing/lesson-demo.js";
import { AllLessons } from "../../../src/components/marketing/all-lessons.js";
import { FeatureShowcase } from "../../../src/components/marketing/feature-showcase.js";
import { HowItWorks } from "../../../src/components/marketing/how-it-works.js";
import { CtaSection } from "../../../src/components/marketing/cta-section.js";
import PricingContent, { metadata as pricing } from "../../../src/app/(marketing)/pricing/page.js";
import HowItWorksContent, { metadata as howItWorks } from "../../../src/app/(marketing)/how-it-works/page.js";
import AboutContent, { metadata as about } from "../../../src/app/(marketing)/about/page.js";
import TermsContent, { metadata as terms } from "../../../src/app/(marketing)/terms/page.js";
import PrivacyContent, { metadata as privacy } from "../../../src/app/(marketing)/privacy/page.js";
import "../../../src/components/marketing/landing-page.css";
import "../../../src/components/marketing/paper-pages.css";

function useTitle(title: string) { useEffect(() => { document.title = title; }, [title]); }
const titleOf = (metadata: { title?: unknown }, fallback: string) => `${typeof metadata.title === "string" ? metadata.title : fallback} · Hybridtutors`;

export function LandingPage() {
  useTitle("Hybridtutors — A-Level STEM Tutoring, Grounded in Every Session");
  return <><Hero/><LessonDemo/><FeatureShowcase/><AllLessons/><HowItWorks/><CtaSection/></>;
}
export function PricingPage() { useTitle(titleOf(pricing, "Pricing")); return <PricingContent/>; }
export function HowItWorksPage() { useTitle(titleOf(howItWorks, "How it works")); return <HowItWorksContent/>; }
export function TermsPage() { useTitle(titleOf(terms, "Terms of service")); return <TermsContent/>; }
export function PrivacyPage() { useTitle(titleOf(privacy, "Privacy policy")); return <PrivacyContent/>; }
export function AboutPage() { useTitle(titleOf(about, "About")); return <AboutContent/>; }
