import type { MouseEvent } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { DASHBOARD_ROUTE_BY_PAGE } from '../../appRoutes';
import type { NavPage } from '../Sidebar';
import { BrandMark } from '../ui/BrandMark';
import { Button } from '../ui/Button';
import { Reveal } from '../ui/Reveal';
import { DuskScene } from '../visual/DuskScene';
import { RidgeDivider } from '../visual/RidgeDivider';

interface LandingFooterProps {
  onLaunchDashboard: () => void;
  onOpenDashboardPage: (page: NavPage) => void;
}

const EXPLORE_LINKS = [
  { label: 'Platform', href: '#platform' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Satellite Intelligence', href: '#satellite' },
  { label: 'AI Detection', href: '#ai-detection' },
  { label: 'Technology', href: '#technology' },
];

const OPERATIONS_LINKS: { label: string; page: NavPage }[] = [
  { label: 'Overview', page: 'overview' },
  { label: 'Incident Monitoring', page: 'monitoring' },
  { label: 'Satellite Intelligence', page: 'satellite' },
  { label: 'Detection Events', page: 'detections' },
  { label: 'Alerts & Response', page: 'alerts' },
];

function handleDashboardLink(
  event: MouseEvent<HTMLAnchorElement>,
  page: NavPage,
  onOpenDashboardPage: (target: NavPage) => void,
) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  event.preventDefault();
  onOpenDashboardPage(page);
}

const COPYRIGHT_YEAR = new Date().getFullYear();

export function LandingFooter({ onLaunchDashboard, onOpenDashboardPage }: LandingFooterProps) {
  return (
    <footer className="relative overflow-hidden bg-canvas">
      {/* Last-light panorama: bookends the hero scene */}
      <section
        id="launch"
        aria-labelledby="closing-cta-heading"
        className="relative isolate overflow-hidden"
      >
        <div aria-hidden="true" className="absolute inset-0 -z-20">
          <DuskScene variant="cta" />
        </div>
        <div aria-hidden="true" className="cta-scrim pointer-events-none absolute inset-0 -z-10" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10">
          <RidgeDivider className="text-canvas" />
        </div>

        <div className="relative z-10 mx-auto flex min-h-[32rem] w-full max-w-[1320px] items-center justify-center px-5 pb-24 pt-36 sm:min-h-[36rem] sm:px-8 sm:pb-28 sm:pt-40 lg:min-h-[40rem] lg:px-10 lg:pb-32 lg:pt-44">
          <Reveal variant="soft" delay={40} className="w-full">
            <div className="mx-auto max-w-3xl text-center">
              <p className="inline-flex items-center justify-center gap-3 font-mono text-[11px] font-medium uppercase tracking-[0.24em] text-sun">
                <span aria-hidden="true" className="h-px w-6 bg-sun/70" />
                Operations dashboard
                <span aria-hidden="true" className="h-px w-6 bg-sun/70" />
              </p>
              <h2
                id="closing-cta-heading"
                className="mt-5 text-balance font-display text-[clamp(2.2rem,5vw,4.1rem)] font-semibold leading-[1.0] tracking-[-0.04em] text-ink [text-shadow:0_4px_40px_rgba(20,8,30,0.55)]"
              >
                From signal to{' '}
                <span className="text-sunset-gradient [filter:drop-shadow(0_3px_18px_rgba(20,8,30,0.45))]">informed action.</span>
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-[#f8e4da] [text-shadow:0_1px_18px_rgba(20,8,30,0.55)] sm:text-base">
                Open the AMBER operations dashboard to work with satellite observations,
                detection events, CV outputs, evidence correlation, and alert review.
              </p>

              <div className="mt-8 flex justify-center">
                <Button size="lg" onClick={onLaunchDashboard} className="w-full sm:w-auto">
                  Launch Dashboard
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1"
                  />
                </Button>
              </div>
              <p className="mt-5 text-xs leading-5 text-ink/80 [text-shadow:0_1px_14px_rgba(20,8,30,0.6)]">
                Human review stays in the loop — alerts are never approved or dispatched
                automatically.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="relative overflow-hidden bg-gradient-to-b from-ridge-front via-canvas to-canvas">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-coral/30 to-transparent"
        />
        <div
          aria-hidden="true"
          className="landing-contour landing-contour-soft pointer-events-none absolute inset-0 opacity-35"
        />

        <div className="relative mx-auto max-w-[1320px] px-5 pb-10 pt-16 sm:px-8 sm:pt-20 lg:px-10">
          <div className="grid gap-10 border-b border-line/60 pb-12 lg:grid-cols-[1.35fr_0.65fr_0.65fr_0.9fr] lg:gap-8">
            <Reveal variant="soft" delay={0}>
              <a
                href="#top"
                aria-label="AMBER — back to top"
                className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
              >
                <BrandMark />
              </a>
              <p className="mt-5 max-w-sm text-sm leading-6 text-ink-muted">
                An AI-powered, multi-source fire detection and early-warning platform focused on
                India.
              </p>
              <p className="mt-4 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-peach/70">
                Satellite · Geospatial · Computer vision
              </p>
            </Reveal>

            <Reveal variant="soft" delay={70}>
              <nav aria-label="Footer explore links">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-peach/75">
                  Explore
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {EXPLORE_LINKS.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        className="link-underline rounded text-sm text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </Reveal>

            <Reveal variant="soft" delay={140}>
              <nav aria-label="Footer operations links">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-peach/75">
                  Operations
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {OPERATIONS_LINKS.map((link) => (
                    <li key={link.page}>
                      <a
                        href={DASHBOARD_ROUTE_BY_PAGE[link.page]}
                        onClick={(event) => handleDashboardLink(event, link.page, onOpenDashboardPage)}
                        className="link-underline rounded text-sm text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </Reveal>

            <Reveal variant="soft" delay={210}>
              <div>
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-peach/75">
                  Data & provenance
                </h3>
                <p className="mt-4 text-sm leading-6 text-ink-muted">
                  VIIRS observations are thermal anomalies, not confirmed wildfires. CV outputs are
                  unverified candidate detections. Evidence correlations are provisional associations.
                </p>
              </div>
            </Reveal>
          </div>

          <Reveal variant="soft" delay={260}>
            <div className="flex flex-col gap-2 py-7 text-xs text-ink-faint lg:flex-row lg:items-center lg:justify-between">
              <p>© {COPYRIGHT_YEAR} AMBER · Geospatial Fire Intelligence</p>
              <p className="max-w-3xl text-pretty leading-5 lg:text-right">
                Earth-at-night visual: NASA&apos;s Scientific Visualization Studio,{' '}
                <em className="not-italic text-ink-muted">Earth at Night 2012</em> (public domain).
                Illustrative composites are not live observation feeds.
              </p>
            </div>
          </Reveal>

          <Reveal variant="soft" delay={320}>
            <div className="flex flex-col gap-5 border-t border-line/50 pt-6 text-xs text-ink-faint sm:flex-row sm:items-start sm:justify-between">
              <p className="max-w-4xl leading-6">
                <span className="font-medium text-ink-muted">Scientific note:</span> AMBER is a
                decision-support platform. Satellite hotspots indicate thermal anomalies;
                computer-vision scores are uncalibrated; evidence correlations are provisional; alerts
                require human review and are not automatically approved or dispatched.
              </p>
              <a
                href="#top"
                className="group inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-sun/20 bg-[#1b0d28]/70 px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-muted transition-[border-color,color,background-color,translate,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-sun/50 hover:bg-[#251434] hover:text-ink hover:shadow-[0_12px_28px_-18px_rgba(255,160,120,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
              >
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 -rotate-45 transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
                Back to top
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </footer>
  );
}
