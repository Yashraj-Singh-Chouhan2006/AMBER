import { useEffect, useRef, type ReactNode } from 'react';
import { Sidebar, type NavPage } from '../components/Sidebar';
import type { HealthStatus } from '../types/amber';

interface DashboardLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  health: HealthStatus | null;
  onRefresh: () => void;
  loading: boolean;
  error: string | null;
  children: ReactNode;
}

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  monitoring: 'Incident Monitoring & Geospatial Map',
  satellite: 'Satellite Intelligence & FIRMS Ingestion',
  detections: 'Detection Events',
  alerts: 'Alerts & Response',
  cv: 'Computer Vision Detection',
  live: 'Live Camera Monitoring',
  correlation: 'Satellite–Camera Evidence Correlation',
};

const PAGE_SUBTITLES: Record<NavPage, string> = {
  overview: 'Live situational map, priority alerts, and recent fire activity across India.',
  monitoring: 'Inspect map markers, filter satellite passes, and manage verified incidents.',
  satellite: 'NASA FIRMS VIIRS & MODIS thermal observations, analytics, and ingestion runs.',
  detections: 'Unified stream of candidate satellite, camera, and sensor detection events.',
  alerts: 'Review pending alerts and authorize response notifications.',
  cv: 'Upload imagery to run YOLO11s ONNX fire and smoke detection.',
  live: 'Stream live webcam or RTSP frames for continuous fire and smoke inference.',
  correlation: 'Link nearby satellite hotspots with camera detections across time.',
};

export function DashboardLayout({
  activePage,
  onNavigate,
  health,
  onRefresh,
  loading,
  error,
  children,
}: DashboardLayoutProps) {
  const backdropRef = useRef<HTMLImageElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const isHealthy = health?.status === 'ok';

  // Subtle scroll-linked parallax on the backdrop when page is scrollable
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      if (!backdropRef.current) return;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      if (maxScroll <= 8) {
        backdropRef.current.style.transform = 'scale(1.04) translate3d(0, 0, 0)';
        return;
      }
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      backdropRef.current.style.transform = `scale(1.04) translate3d(0, ${-(progress * 28).toFixed(1)}px, 0)`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateParallax);
    };

    updateParallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [activePage]);

  // Smooth scroll-reveal for below-the-fold panels
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') return;

    const panels = Array.from(root.querySelectorAll<HTMLElement>('.amber-panel'));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('amber-scroll-pending');
            entry.target.classList.add('amber-scroll-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    for (const panel of panels) {
      const rect = panel.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        panel.classList.add('amber-scroll-pending');
        observer.observe(panel);
      }
    }

    return () => observer.disconnect();
  }, [activePage]);

  return (
    <div className="dashboard-shell relative flex min-h-screen flex-col text-ink lg:flex-row">
      {/* Subtle Atmospheric Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <img
          ref={backdropRef}
          src="/images/amber-s2-plate.jpg"
          alt=""
          className="h-full w-full object-cover opacity-[0.08] transition-transform duration-150 ease-out"
          style={{ transform: 'scale(1.04) translate3d(0, 0, 0)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#110F0E]/80 via-[#110F0E]/75 to-[#110F0E]/96" />
      </div>

      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        health={health}
        onRefresh={onRefresh}
        loading={loading}
      />

      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Single Clean Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#EDE3DA]/10 bg-[#110F0E]/85 px-5 py-3.5 backdrop-blur-xl lg:px-8">
          <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-semibold tracking-[-0.01em] text-[#EDE3DA] sm:text-xl">
                {PAGE_TITLES[activePage]}
              </h1>
              <p className="mt-0.5 text-xs text-[#847469]">
                {PAGE_SUBTITLES[activePage]}
              </p>
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] ${
                  isHealthy
                    ? 'border-mint/25 bg-mint/10 text-mint'
                    : 'border-crimson/25 bg-crimson/10 text-crimson'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${isHealthy ? 'bg-mint' : 'bg-crimson'}`}
                />
                DB: {isHealthy ? 'healthy' : 'offline'}
              </span>
              <span className="rounded-full border border-[#C5794B]/30 bg-[#C5794B]/10 px-2.5 py-1 font-mono text-[10px] text-[#E29B6F]">
                Phase 1 · Satellite Intelligence
              </span>
            </div>
          </div>
        </header>

        <div
          ref={contentRef}
          className="mx-auto w-full max-w-[1520px] flex-1 space-y-5 p-5 lg:p-8"
        >
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-crimson/35 bg-[#1F1212]/90 px-4 py-3 text-xs text-[#ffd9da]"
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-crimson"
                />
                <span>Backend connection error: {error}</span>
              </span>
              <button
                type="button"
                onClick={onRefresh}
                className="rounded-lg border border-crimson/40 bg-[#121110] px-3 py-1 text-xs font-medium text-ink transition hover:border-crimson/80"
              >
                Retry
              </button>
            </div>
          )}
          <div key={activePage} className="dashboard-page-enter space-y-5">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
