import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Flame,
  GitMerge,
  Satellite,
  ShieldCheck,
} from 'lucide-react';
import type { NavPage } from '../components/Sidebar';

interface LandingPageProps {
  onLaunchDashboard: () => void;
  onOpenDashboardPage: (page: NavPage) => void;
}

interface CapabilityStrip {
  index: string;
  title: string;
  subtitle: string;
  page: NavPage;
  icon: typeof Satellite;
}

interface CreatorProfile {
  name: string;
  enrollmentId: string;
  focus: string;
}

const CAPABILITY_STRIPS: CapabilityStrip[] = [
  {
    index: '01',
    title: 'Satellite Intelligence',
    subtitle: 'NASA FIRMS VIIRS & MODIS thermal anomalies with India polygon filtering.',
    page: 'satellite',
    icon: Satellite,
  },
  {
    index: '02',
    title: 'Vision Detection',
    subtitle: 'YOLO11s ONNX fire & smoke inference on uploaded frames and live cameras.',
    page: 'live',
    icon: Camera,
  },
  {
    index: '03',
    title: 'Evidence Correlation',
    subtitle: 'Spatial-temporal association linking orbital hotspots with visual detections.',
    page: 'correlation',
    icon: GitMerge,
  },
  {
    index: '04',
    title: 'Incident Governance',
    subtitle: 'Operator-verified incidents, append-only audit trails, and authorized alerts.',
    page: 'monitoring',
    icon: ShieldCheck,
  },
];

const CREATORS: CreatorProfile[] = [
  {
    name: 'Yashraj Singh Chouhan',
    enrollmentId: '0818CL241231',
    focus: 'System Architecture, Geospatial Pipeline & Operations UI',
  },
  {
    name: 'Yashwin Sisodiya',
    enrollmentId: '0818CL241232',
    focus: 'Computer Vision Training, ONNX Inference & Calibration',
  },
  {
    name: 'Tanishk Varma',
    enrollmentId: '0818CL241206',
    focus: 'Evidence Correlation, Incident Lifecycle & Validation',
  },
];

const HERO_LETTERS = ['A', 'M', 'B', 'E', 'R'];

export function LandingPage({
  onLaunchDashboard,
  onOpenDashboardPage,
}: LandingPageProps) {
  const [activeStage, setActiveStage] = useState<0 | 1>(0);
  const wheelLockRef = useRef(0);

  const goToStage = useCallback((stage: 0 | 1) => {
    setActiveStage(stage);
  }, []);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const now = Date.now();
      if (now - wheelLockRef.current < 550) return;
      if (Math.abs(event.deltaY) < 28) return;

      if (event.deltaY > 0 && activeStage === 0) {
        wheelLockRef.current = now;
        setActiveStage(1);
      } else if (event.deltaY < 0 && activeStage === 1) {
        const stageTwoEl = document.getElementById('amber-stage-two');
        if (!stageTwoEl || stageTwoEl.scrollTop <= 4) {
          wheelLockRef.current = now;
          setActiveStage(0);
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' && activeStage === 0) {
        setActiveStage(1);
      } else if (event.key === 'ArrowUp' && activeStage === 1) {
        setActiveStage(0);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeStage]);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#121110] text-[#EDE3DA] selection:bg-[#C5794B]/30 selection:text-[#EDE3DA]">
      <a
        href="#amber-stage-one"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#C5794B] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#121110]"
      >
        Skip to content
      </a>

      {/* Atmospheric Obsidian & Ember Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="ember-glow-drift absolute -top-32 left-1/2 h-[34rem] w-[62rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(197,121,75,0.22)_0%,rgba(93,56,39,0.12)_42%,transparent_72%)] blur-3xl" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#121110] via-[#121110]/85 to-transparent" />
        <div
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #382B24 1px, transparent 1px), linear-gradient(to bottom, #382B24 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      {/* Top Navigation */}
      <header className="relative z-30 border-b border-[#382B24]/80 bg-[#121110]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#5D3827] bg-[#1F1815] text-[#C5794B]">
              <Flame className="h-4 w-4" />
            </span>
            <div>
              <span className="font-display text-sm font-bold tracking-[0.22em] text-[#EDE3DA]">
                AMBER
              </span>
              <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#847469]">
                India Fire Intelligence
              </span>
            </div>
          </div>

          <nav
            aria-label="Landing stage navigation"
            className="hidden items-center gap-2 md:flex"
          >
            <button
              type="button"
              onClick={() => goToStage(0)}
              className={`rounded-full px-3.5 py-1.5 font-mono text-xs transition ${
                activeStage === 0
                  ? 'border border-[#C5794B]/70 bg-[#5D3827]/40 text-[#EDE3DA]'
                  : 'border border-transparent text-[#B8A99D] hover:border-[#382B24] hover:text-[#EDE3DA]'
              }`}
            >
              01 · Overview
            </button>
            <button
              type="button"
              onClick={() => goToStage(1)}
              className={`rounded-full px-3.5 py-1.5 font-mono text-xs transition ${
                activeStage === 1
                  ? 'border border-[#C5794B]/70 bg-[#5D3827]/40 text-[#EDE3DA]'
                  : 'border border-transparent text-[#B8A99D] hover:border-[#382B24] hover:text-[#EDE3DA]'
              }`}
            >
              02 · Project &amp; Creators
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLaunchDashboard}
              className="inline-flex items-center gap-2 rounded-full border border-[#C5794B]/80 bg-[#C5794B] px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#121110] transition hover:bg-[#E29B6F] focus:outline-none focus:ring-2 focus:ring-[#C5794B]"
            >
              Launch Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Two-Stage Motion Viewport */}
      <main className="relative z-20 h-[calc(100vh-73px)] w-full">
        {/* STAGE 1: EMBERS HERO */}
        <section
          id="amber-stage-one"
          aria-hidden={activeStage !== 0}
          className={`absolute inset-0 flex flex-col justify-between px-6 py-8 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] md:py-10 ${
            activeStage === 0
              ? 'pointer-events-auto translate-y-0 opacity-100'
              : 'pointer-events-none -translate-y-12 opacity-0'
          }`}
        >
          <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center">
            <div className="ember-fade-up mb-5 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#5D3827] bg-[#1F1815] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C5794B]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C5794B]" />
                Minor Project · Multi-Source Early Warning
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#847469]">
                WGS 84 · India Region
              </span>
            </div>

            {/* Staggered Letter-by-Letter AMBER Wordmark */}
            <h1
              aria-label="AMBER"
              className="font-display flex flex-wrap items-baseline gap-x-2 text-[clamp(3.75rem,13vw,9.5rem)] font-black leading-[0.88] tracking-[-0.04em] text-[#EDE3DA] sm:gap-x-4"
            >
              {HERO_LETTERS.map((letter, index) => (
                <span
                  key={letter}
                  className="ember-letter"
                  style={{ animationDelay: `${index * 75}ms` }}
                >
                  {letter}
                </span>
              ))}
            </h1>

            <div
              className="ember-fade-up mt-6 grid gap-6 md:grid-cols-[1.35fr_0.65fr] md:items-end"
              style={{ animationDelay: '360ms' }}
            >
              <p className="max-w-2xl text-base leading-relaxed text-[#B8A99D] sm:text-lg">
                AI-Powered Real-Time Multi-Source Fire Detection &amp; Early Warning System.
                AMBER fuses NASA FIRMS orbital thermal telemetry, YOLO11s ONNX visual
                detections, and spatial-temporal evidence correlation under strict
                human-in-the-loop governance.
              </p>

              <div className="flex flex-wrap items-center gap-3 md:justify-end">
                <button
                  type="button"
                  onClick={onLaunchDashboard}
                  className="inline-flex items-center gap-2 rounded-full border border-[#C5794B] bg-[#C5794B] px-6 py-3 text-sm font-semibold text-[#121110] transition hover:bg-[#E29B6F]"
                >
                  Enter Operations Console
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => goToStage(1)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#5D3827] bg-[#1F1815] px-5 py-3 text-sm font-medium text-[#EDE3DA] transition hover:border-[#C5794B] hover:bg-[#29201B]"
                >
                  Project &amp; Creators
                  <ArrowDown className="h-4 w-4 text-[#C5794B]" />
                </button>
              </div>
            </div>
          </div>

          {/* 01 - 04 Numbered Capability Strips */}
          <div className="mx-auto w-full max-w-7xl">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CAPABILITY_STRIPS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.index}
                    type="button"
                    onClick={() => onOpenDashboardPage(item.page)}
                    style={{ animationDelay: `${420 + idx * 70}ms` }}
                    className="ember-fade-up group flex flex-col justify-between rounded-xl border border-[#382B24] bg-[#1F1815]/90 p-4 text-left transition hover:border-[#C5794B]/70 hover:bg-[#29201B]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold tracking-[0.18em] text-[#C5794B]">
                        {item.index}
                      </span>
                      <Icon className="h-4 w-4 text-[#847469] transition group-hover:text-[#C5794B]" />
                    </div>
                    <div className="mt-3">
                      <div className="font-display text-sm font-bold text-[#EDE3DA]">
                        {item.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#B8A99D]">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#382B24]/70 pt-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#847469]">
                Scroll or press ↓ to inspect project brief &amp; creators
              </span>
              <button
                type="button"
                onClick={() => goToStage(1)}
                aria-label="Scroll to Project and Creators"
                className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C5794B] transition hover:text-[#EDE3DA]"
              >
                <span className="ember-pulse-line inline-block h-3 w-[1px] bg-[#C5794B]" />
                02 / Project &amp; Creators
              </button>
            </div>
          </div>
        </section>

        {/* STAGE 2: MINOR PROJECT OVERVIEW & CREATORS */}
        <section
          id="amber-stage-two"
          aria-hidden={activeStage !== 1}
          className={`absolute inset-0 overflow-y-auto px-6 py-8 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] md:py-12 ${
            activeStage === 1
              ? 'pointer-events-auto translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-12 opacity-0'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#382B24] pb-5">
              <div>
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#C5794B]">
                  02 · Minor Project Architecture &amp; Team
                </span>
                <h2 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#EDE3DA] sm:text-4xl">
                  Evidence-First Wildfire Intelligence
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => goToStage(0)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#5D3827] bg-[#1F1815] px-4 py-2 text-xs font-medium text-[#EDE3DA] transition hover:border-[#C5794B]"
                >
                  <ArrowUp className="h-3.5 w-3.5 text-[#C5794B]" />
                  Back to Overview
                </button>
                <button
                  type="button"
                  onClick={onLaunchDashboard}
                  className="inline-flex items-center gap-2 rounded-full border border-[#C5794B] bg-[#C5794B] px-5 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#121110] transition hover:bg-[#E29B6F]"
                >
                  Enter Operations Console
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Minor Project Description Grid */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-[#382B24] bg-[#1F1815] p-6 lg:col-span-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C5794B]">
                  About the Minor Project
                </span>
                <p className="mt-3 text-sm leading-relaxed text-[#EDE3DA]/90 sm:text-base">
                  AMBER separates raw sensor signals from verified emergency decisions.
                  Satellite thermal anomalies from NASA FIRMS (NOAA-21 VIIRS &amp; MODIS),
                  candidate fire/smoke bounding boxes from our fine-tuned YOLO11s ONNX model,
                  and spatial-temporal evidence correlations remain independent records until
                  a human operator reviews them into an Incident and authorizes an Alert.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#382B24] bg-[#181311] p-3.5">
                    <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#847469]">
                      Orbital Telemetry
                    </div>
                    <div className="font-display mt-1 text-lg font-bold text-[#EDE3DA]">
                      VIIRS &amp; MODIS
                    </div>
                    <p className="mt-1 text-xs text-[#B8A99D]">
                      Revision-tracked ingestion with India polygon boundary filtering.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#382B24] bg-[#181311] p-3.5">
                    <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#847469]">
                      Computer Vision
                    </div>
                    <div className="font-display mt-1 text-lg font-bold text-[#EDE3DA]">
                      YOLO11s ONNX
                    </div>
                    <p className="mt-1 text-xs text-[#B8A99D]">
                      CPU-optimized fire &amp; smoke detection for images and live feeds.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#382B24] bg-[#181311] p-3.5">
                    <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#847469]">
                      Governance
                    </div>
                    <div className="font-display mt-1 text-lg font-bold text-[#EDE3DA]">
                      Audit &amp; Control
                    </div>
                    <p className="mt-1 text-xs text-[#B8A99D]">
                      Append-only operator audit logs; zero autonomous public alerts.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#5D3827] bg-[#181311] p-6">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C5794B]">
                    Core Stack
                  </span>
                  <ul className="mt-4 space-y-2.5 font-mono text-xs text-[#B8A99D]">
                    <li className="flex justify-between border-b border-[#382B24] pb-2">
                      <span>Backend</span>
                      <span className="text-[#EDE3DA]">FastAPI · SQLAlchemy · SQLite</span>
                    </li>
                    <li className="flex justify-between border-b border-[#382B24] pb-2">
                      <span>Frontend</span>
                      <span className="text-[#EDE3DA]">React · TypeScript · Leaflet</span>
                    </li>
                    <li className="flex justify-between border-b border-[#382B24] pb-2">
                      <span>Inference</span>
                      <span className="text-[#EDE3DA]">ONNX Runtime · YOLO11s</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Satellite Feed</span>
                      <span className="text-[#EDE3DA]">NASA FIRMS Area API</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDashboardPage('satellite')}
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#5D3827] bg-[#1F1815] px-4 py-2.5 text-xs font-semibold text-[#EDE3DA] transition hover:border-[#C5794B] hover:bg-[#29201B]"
                >
                  Inspect Live Satellite Map
                  <ArrowRight className="h-3.5 w-3.5 text-[#C5794B]" />
                </button>
              </div>
            </div>

            {/* Project Creators */}
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-[#EDE3DA]">
                  Project Creators
                </h3>
                <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#847469]">
                  IIST · B.Tech Minor Project
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {CREATORS.map((creator, idx) => (
                  <article
                    key={creator.enrollmentId}
                    className="rounded-2xl border border-[#382B24] bg-[#1F1815] p-5 transition hover:border-[#C5794B]/70"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#C5794B]">
                        0{idx + 1}
                      </span>
                      <span className="rounded-md border border-[#5D3827] bg-[#181311] px-2.5 py-1 font-mono text-xs font-medium text-[#EDE3DA]">
                        {creator.enrollmentId}
                      </span>
                    </div>
                    <h4 className="font-display mt-4 text-lg font-bold text-[#EDE3DA]">
                      {creator.name}
                    </h4>
                    <p className="mt-2 text-xs leading-relaxed text-[#B8A99D]">
                      {creator.focus}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
