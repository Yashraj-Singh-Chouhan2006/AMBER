import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavPage } from '../components/Sidebar';

interface LandingPageProps {
  onLaunchDashboard: () => void;
  onOpenDashboardPage: (page: NavPage) => void;
}

interface CapabilityStrip {
  index: string;
  line1: string;
  line2: string;
  page: NavPage;
}

interface CreatorProfile {
  name: string;
  enrollmentId: string;
  role: string;
  bgPosition: string;
}

const CAPABILITY_STRIPS: CapabilityStrip[] = [
  {
    index: '01',
    line1: 'NASA FIRMS',
    line2: 'VIIRS & MODIS',
    page: 'satellite',
  },
  {
    index: '02',
    line1: 'YOLO11s ONNX',
    line2: 'Fire & Smoke',
    page: 'live',
  },
  {
    index: '03',
    line1: 'Spatial-Temporal',
    line2: 'Correlation',
    page: 'correlation',
  },
  {
    index: '04',
    line1: 'Operator Audit',
    line2: '& Alerts',
    page: 'monitoring',
  },
];

const CREATORS: CreatorProfile[] = [
  {
    name: 'Yashraj Singh Chouhan',
    enrollmentId: '0818CL241231',
    role: 'Architecture & Geospatial UI',
    bgPosition: '0% 0%',
  },
  {
    name: 'Yashwin Sisodiya',
    enrollmentId: '0818CL241232',
    role: 'YOLO11s & ONNX Inference',
    bgPosition: '100% 0%',
  },
  {
    name: 'Tanishk Varma',
    enrollmentId: '0818CL241206',
    role: 'Correlation & Governance',
    bgPosition: '0% 100%',
  },
];

const HERO_LETTERS = ['A', 'M', 'B', 'E', 'R'];
const LETTER_DELAYS_MS = [0, 100, 270, 200, 350];

export function LandingPage({
  onLaunchDashboard,
  onOpenDashboardPage,
}: LandingPageProps) {
  const [loaded, setLoaded] = useState(false);
  const [activeStage, setActiveStage] = useState<0 | 1>(0);
  const wheelLockRef = useRef(0);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setLoaded(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const goToStage = useCallback((stage: 0 | 1) => {
    setActiveStage(stage);
  }, []);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const now = Date.now();
      if (now - wheelLockRef.current < 650) return;
      if (Math.abs(event.deltaY) < 12) return;

      if (event.deltaY > 0 && activeStage === 0) {
        wheelLockRef.current = now;
        setActiveStage(1);
      } else if (event.deltaY < 0 && activeStage === 1) {
        wheelLockRef.current = now;
        setActiveStage(0);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.key === 'ArrowDown' || event.key === 'PageDown') &&
        activeStage === 0
      ) {
        event.preventDefault();
        setActiveStage(1);
      } else if (
        (event.key === 'ArrowUp' || event.key === 'PageUp') &&
        activeStage === 1
      ) {
        event.preventDefault();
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
    <main
      className={`amber-stage ${loaded ? 'is-loaded' : ''} ${
        activeStage === 1 ? 'is-s2' : ''
      }`}
      aria-live="polite"
    >
      {/* Full-bleed atmospheric backdrop plates */}
      <img
        className="amber-plate amber-plate-h1"
        src="/images/amber-hero-plate.jpg"
        alt=""
        decoding="async"
      />
      <img
        className="amber-plate amber-plate-s2"
        src="/images/amber-s2-plate.jpg"
        alt=""
        decoding="async"
      />
      <div className="amber-shade" aria-hidden="true" />

      {/* Foreground giant AMBER wordmark + incoming amber fire glow + forest silhouettes */}
      <div className="amber-fg" aria-hidden="true">
        {/* Orbital Satellite & Thermal Scan Cone at top detecting the approaching ember glow */}
        <div
          className="amber-satellite-rig pointer-events-none absolute right-[20%] top-[12%] z-10 hidden md:block"
          style={{ width: '280px', height: '260px' }}
        >
          <svg viewBox="0 0 280 260" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="amberScanCone" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.48" />
                <stop offset="45%" stopColor="#C5794B" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#C5794B" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Subtle orbital trajectory arc */}
            <path
              d="M-60 44 Q130 12 330 62"
              fill="none"
              stroke="#EDE3DA"
              strokeOpacity="0.18"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            {/* Sweeping infrared scan cone */}
            <polygon
              points="140,42 52,255 228,255"
              fill="url(#amberScanCone)"
              className="amber-scan-beam"
            />
            {/* Satellite body & solar arrays */}
            <g transform="translate(140, 38) rotate(-14)">
              {/* Left & right solar wings */}
              <rect x="-46" y="-8" width="28" height="16" rx="1.5" fill="#1F1815" stroke="#C5794B" strokeWidth="1.2" />
              <line x1="-37" y1="-8" x2="-37" y2="8" stroke="#5D3827" strokeWidth="0.9" />
              <line x1="-27" y1="-8" x2="-27" y2="8" stroke="#5D3827" strokeWidth="0.9" />
              <rect x="18" y="-8" width="28" height="16" rx="1.5" fill="#1F1815" stroke="#C5794B" strokeWidth="1.2" />
              <line x1="27" y1="-8" x2="27" y2="8" stroke="#5D3827" strokeWidth="0.9" />
              <line x1="37" y1="-8" x2="37" y2="8" stroke="#5D3827" strokeWidth="0.9" />
              {/* Struts */}
              <line x1="-18" y1="0" x2="-10" y2="0" stroke="#EDE3DA" strokeWidth="1.4" />
              <line x1="10" y1="0" x2="18" y2="0" stroke="#EDE3DA" strokeWidth="1.4" />
              {/* Bus */}
              <rect x="-10" y="-10" width="20" height="20" rx="2" fill="#29201B" stroke="#EDE3DA" strokeWidth="1.3" />
              {/* Thermal nadir sensor */}
              <circle cx="0" cy="11" r="3.5" fill="#F59E0B" />
              <circle cx="0" cy="11" r="7" fill="none" stroke="#F59E0B" strokeOpacity="0.55" strokeWidth="1" />
            </g>
          </svg>
        </div>

        {/* Incoming Wildfire Amber Glow on the Forest Horizon */}
        <div
          className="absolute inset-x-0 bottom-[14%] h-44 bg-[radial-gradient(ellipse_55%_65%_at_58%_92%,rgba(245,158,11,0.42)_0%,rgba(249,115,22,0.24)_38%,rgba(197,121,75,0.08)_68%,transparent_100%)] blur-2xl"
        />

        {/* Rising Ember Sparks indicating incoming fire */}
        <div className="absolute inset-x-0 bottom-[18%] h-40">
          {[
            { left: '42%', delay: '0s', size: '3px' },
            { left: '47%', delay: '1.2s', size: '4px' },
            { left: '53%', delay: '0.5s', size: '3px' },
            { left: '58%', delay: '2.1s', size: '5px' },
            { left: '63%', delay: '1.6s', size: '3px' },
            { left: '67%', delay: '0.9s', size: '4px' },
            { left: '72%', delay: '2.7s', size: '3px' },
            { left: '36%', delay: '2.4s', size: '3px' },
          ].map((spark, i) => (
            <span
              key={i}
              className="amber-ember-spark absolute bottom-0 rounded-full bg-[#F59E0B] shadow-[0_0_10px_#F97316]"
              style={{
                left: spark.left,
                width: spark.size,
                height: spark.size,
                animationDelay: spark.delay,
              }}
            />
          ))}
        </div>

        <div className="amber-word">
          {HERO_LETTERS.map((letter, idx) => (
            <span
              key={letter}
              className="amber-word-letter"
              style={{ transitionDelay: `${420 + LETTER_DELAYS_MS[idx]}ms` }}
            >
              {letter}
            </span>
          ))}
        </div>

        {/* Left & Right foreground forest ridge + conifer tree silhouettes */}
        <svg
          className="amber-mound amber-mound-l"
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="ridgeGradL" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E1612" />
              <stop offset="35%" stopColor="#141110" />
              <stop offset="100%" stopColor="#121110" />
            </linearGradient>
          </defs>
          <path
            d="M0 145 Q190 105 390 148 T760 175 L1440 190 L1440 280 L0 280 Z"
            fill="url(#ridgeGradL)"
          />
          {/* Pine / forest silhouettes along left ridge */}
          <path
            d="M42 142 L56 88 L70 142 Z M50 118 L66 64 L82 118 Z M115 130 L132 72 L149 130 Z M172 126 L186 80 L200 126 Z M238 134 L256 68 L274 134 Z M312 142 L327 92 L342 142 Z M428 158 L446 96 L464 158 Z M496 164 L510 114 L524 164 Z M594 170 L610 116 L626 170 Z M654 174 L668 126 L682 174 Z"
            fill="#141110"
            stroke="#5D3827"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <path
            d="M0 145 Q190 105 390 148 T760 175"
            fill="none"
            stroke="#C5794B"
            strokeWidth="1.2"
            strokeOpacity="0.45"
          />
        </svg>

        <svg
          className="amber-mound amber-mound-r"
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="ridgeGradR" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D1511" />
              <stop offset="38%" stopColor="#141110" />
              <stop offset="100%" stopColor="#121110" />
            </linearGradient>
          </defs>
          <path
            d="M0 190 L700 175 Q960 125 1190 146 T1440 132 L1440 280 L0 280 Z"
            fill="url(#ridgeGradR)"
          />
          {/* Pine / forest silhouettes along right ridge */}
          <path
            d="M748 172 L764 114 L780 172 Z M820 164 L838 98 L856 164 Z M892 154 L907 104 L922 154 Z M966 146 L985 78 L1004 146 Z M1044 144 L1060 92 L1076 144 Z M1124 148 L1143 82 L1162 148 Z M1218 144 L1234 90 L1250 144 Z M1294 138 L1313 72 L1332 138 Z M1370 134 L1385 84 L1400 134 Z"
            fill="#141110"
            stroke="#C5794B"
            strokeOpacity="0.4"
            strokeWidth="1"
          />
          <path
            d="M700 175 Q960 125 1190 146 T1440 132"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.2"
            strokeOpacity="0.42"
          />
        </svg>
      </div>

      {/* Top Navigation */}
      <header className="amber-nav">
        <button
          type="button"
          onClick={() => goToStage(0)}
          aria-label="AMBER home"
          className="flex items-center gap-3 text-left"
        >
          <svg
            className="h-11 w-11 text-[#EDE3DA]"
            viewBox="0 0 56 56"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="28" cy="28" r="25" />
            <circle
              cx="28"
              cy="28"
              r="20"
              strokeWidth="0.8"
              strokeDasharray="1.5 3"
              strokeOpacity="0.7"
            />
            <path
              d="M28 13c4 6 8.5 9 8.5 15.5a8.5 8.5 0 0 1-17 0c0-3.8 1.8-5.8 3.8-7.6 0 2.8 1 4.8 2.8 5.6-.9-4.8 0-8.6 1.9-13.5Z"
              fill="#C5794B"
              stroke="none"
            />
            <path d="M18 41h20" strokeLinecap="round" strokeOpacity="0.75" />
          </svg>
        </button>

        <nav aria-label="Primary landing navigation">
          <ul className="amber-nav-links">
            <li>
              <button type="button" onClick={() => onOpenDashboardPage('satellite')}>
                Satellite
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenDashboardPage('live')}>
                Vision
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenDashboardPage('correlation')}>
                Correlation
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenDashboardPage('monitoring')}>
                Incidents
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => goToStage(activeStage === 0 ? 1 : 0)}
                className={activeStage === 1 ? 'text-[#C5794B]' : ''}
              >
                Project &amp; Creators
              </button>
            </li>
          </ul>
        </nav>

        <button
          type="button"
          onClick={onLaunchDashboard}
          className="rounded-full border border-[#EDE3DA]/30 bg-[#1F1815]/80 px-5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#EDE3DA] transition hover:border-[#C5794B] hover:bg-[#C5794B] hover:text-[#121110]"
        >
          Launch Dashboard
        </button>
      </header>

      {/* STAGE 1: CINEMATIC HERO */}
      <section
        id="amber-stage-one"
        aria-hidden={activeStage !== 0}
        className="amber-h1-layer"
      >
        <h1 className="amber-hero-title amber-ui">
          Orbital Thermal &amp;
          <br />
          Vision Intelligence.
        </h1>

        <p className="amber-hero-body amber-ui">
          AI-Powered Real-Time Multi-Source Fire Detection &amp; Early Warning System
          for India.
        </p>

        {/* Left technical telemetry glyph rail */}
        <div className="amber-glyphs" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M8 1v14M3.5 5h9" />
          </svg>
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M8 2l5 6-5 6-5-6z" />
          </svg>
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M8 3v10M3 8h10" />
          </svg>
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="8" cy="3" r="1.2" />
            <circle cx="3" cy="8" r="1.2" />
            <circle cx="13" cy="8" r="1.2" />
            <circle cx="8" cy="13" r="1.2" />
          </svg>
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M8 2L14 14H2z M5 10h6" />
          </svg>
        </div>

        {/* Preview card CTA to enter dashboard */}
        <button
          type="button"
          onClick={onLaunchDashboard}
          aria-label="Enter Operations Console"
          className="amber-vcard amber-ui group"
          style={{
            backgroundImage: "url('/images/amber-s2-plate.jpg')",
            backgroundPosition: '60% 45%',
          }}
        >
          <span className="absolute inset-0 bg-[#121110]/35 transition group-hover:bg-[#121110]/15" />
          <svg
            className="relative z-10 mx-auto h-7 w-7 text-[#EDE3DA] transition group-hover:scale-110 group-hover:text-[#C5794B]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          >
            <path d="M7 4l12 8-12 8z" />
          </svg>
          <span className="relative z-10 mt-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-[#EDE3DA]/90">
            Console
          </span>
        </button>

        {/* Bottom 01 - 04 Architectural Index */}
        <div className="amber-caps">
          {CAPABILITY_STRIPS.map((item) => (
            <button
              key={item.index}
              type="button"
              onClick={() => onOpenDashboardPage(item.page)}
              className="amber-cap amber-ui"
            >
              <b>{item.index}</b>
              <span>
                {item.line1}
                <br />
                {item.line2}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* STAGE 2: PROJECT BRIEF & 3 CREATOR PORTRAIT CARDS */}
      <section
        id="amber-stage-two"
        aria-hidden={activeStage !== 1}
        className="amber-s2-layer"
      >
        <h2 className="amber-s2-title">
          Evidence-First
          <br />
          Wildfire
          <br />
          Intelligence.
        </h2>

        <p className="amber-s2-body">
          AMBER is our Minor Project integrating NASA FIRMS VIIRS/MODIS satellite
          telemetry, fine-tuned YOLO11s ONNX fire and smoke detection, and
          spatial-temporal evidence correlation—keeping every candidate observation
          separate until an operator verifies an incident and authorizes alerts.
        </p>

        <div className="amber-s2-actions amber-ui">
          <button
            type="button"
            onClick={onLaunchDashboard}
            className="group inline-flex items-center gap-3 text-left font-mono text-xs uppercase tracking-[0.16em] text-[#EDE3DA] transition hover:text-[#C5794B]"
          >
            <svg
              className="h-6 w-6 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              viewBox="0 0 26 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M3 23L23 3M8 3h15v15" />
            </svg>
            Enter Console
          </button>

          <button
            type="button"
            onClick={() => goToStage(0)}
            className="border-l border-[#EDE3DA]/25 pl-4 font-mono text-xs uppercase tracking-[0.16em] text-[#B8A99D] transition hover:text-[#EDE3DA]"
          >
            Back to Overview
          </button>
        </div>

        {/* 3 Architectural Creator Cards */}
        <div className="amber-s2-cards amber-ui">
          {CREATORS.map((creator, idx) => (
            <article key={creator.enrollmentId} className="amber-creator-card">
              <div
                className="amber-creator-card-bg"
                style={{
                  backgroundImage:
                    idx === 1
                      ? "url('/images/amber-hero-plate.jpg')"
                      : "url('/images/amber-s2-plate.jpg')",
                  backgroundPosition: creator.bgPosition,
                }}
              />
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-medium tracking-[0.16em] text-[#C5794B]">
                    0{idx + 1}
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-[#EDE3DA]/85">
                    {creator.enrollmentId}
                  </span>
                </div>

                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8A99D]">
                    {creator.role}
                  </div>
                  <h3 className="mt-1 font-display text-base font-semibold uppercase tracking-[0.02em] text-[#EDE3DA]">
                    {creator.name}
                  </h3>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
