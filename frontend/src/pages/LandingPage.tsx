import type { NavPage } from '../components/Sidebar';
import { AiDetectionShowcase } from '../components/landing/AiDetectionShowcase';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorks } from '../components/landing/HowItWorks';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNav } from '../components/landing/LandingNav';
import { PlatformOverview } from '../components/landing/PlatformOverview';
import { SatelliteShowcase } from '../components/landing/SatelliteShowcase';
import { TechnologyOverview } from '../components/landing/TechnologyOverview';

interface LandingPageProps {
  onLaunchDashboard: () => void;
  onOpenDashboardPage: (page: NavPage) => void;
}

export function LandingPage({ onLaunchDashboard, onOpenDashboardPage }: LandingPageProps) {
  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-sun focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#2a1320] focus:shadow-[0_12px_34px_-10px_rgba(255,130,105,0.8)]"
      >
        Skip to content
      </a>

      <LandingNav onLaunchDashboard={onLaunchDashboard} />

      <main id="main-content">
        <HeroSection onLaunchDashboard={onLaunchDashboard} />
        <PlatformOverview />
        <HowItWorks />
        <SatelliteShowcase />
        <AiDetectionShowcase />
        <TechnologyOverview />
      </main>

      <LandingFooter
        onLaunchDashboard={onLaunchDashboard}
        onOpenDashboardPage={onOpenDashboardPage}
      />
    </div>
  );
}
