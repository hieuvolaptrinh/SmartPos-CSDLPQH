import React from "react";
import { LandingHeader } from "@/components/landing/header";
import { HeroSection } from "@/components/landing/hero-section";
import { BankCarousel } from "@/components/landing/bank-carousel";
import { ChannelsSection } from "@/components/landing/channels-section";
import { CorePillarsSection } from "@/components/landing/core-pillars-section";
import { WorkflowSection } from "@/components/landing/workflow-section";
import { FeaturesMatrix } from "@/components/landing/features-matrix";
import { ComparisonSection } from "@/components/landing/comparison-section";
import { RoiCalculator } from "@/components/landing/roi-calculator";
import { SecurityBanner } from "@/components/landing/security-banner";
import { FaqSection } from "@/components/landing/faq-section";
import { CtaSection } from "@/components/landing/cta-section";
import { LandingFooter } from "@/components/landing/footer";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-blue-600 selection:text-white antialiased">
      {/* 1. Header Navigation */}
      <LandingHeader />

      <main>
        {/* 2. Hero Section: Headline, Stats, VietQR Demo & Code Preview */}
        <HeroSection />

        {/* 3. Napas 24/7 Bank Infinite Logo Carousel */}
        <BankCarousel />

        {/* 4. Multi-channel Solutions: POS, Dashboard, Remote */}
        <ChannelsSection />

        {/* 5. Core Pillars: Direct A2A, Lean 99% cost reduction, Realtime stock deduction */}
        <CorePillarsSection />

        {/* 6. 3-Step Lean Workflow with animated arrows */}
        <WorkflowSection />

        {/* 7. Comprehensive Features Matrix */}
        <FeaturesMatrix />

        {/* 8. Comparison Table: Traditional vs SmartPOS */}
        <ComparisonSection />

        {/* 9. Interactive ROI Calculator */}
        <RoiCalculator />

        {/* 10. Security & Compliance Badges */}
        <SecurityBanner />

        {/* 11. Frequently Asked Questions */}
        <FaqSection />

        {/* 12. Bottom CTA Banner */}
        <CtaSection />
      </main>

      {/* 13. Technical Footer */}
      <LandingFooter />
    </div>
  );
}
