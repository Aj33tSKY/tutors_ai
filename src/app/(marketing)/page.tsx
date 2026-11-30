import { Hero } from "@/components/marketing/hero";
import { AllLessons } from "@/components/marketing/all-lessons";
import "@/components/marketing/landing-page.css";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { CtaSection } from "@/components/marketing/cta-section";

export default function HomePage() {
  return (
    <>
      <Hero />
      <FeatureShowcase />
      <AllLessons />
      <HowItWorks />
      <CtaSection />
    </>
  );
}
