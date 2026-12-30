import type { CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Cpu,
  MapPinned,
  Satellite,
  ShieldCheck,
} from 'lucide-react';
import { useHeroParallax } from '../../hooks/useHeroParallax';
import { Button } from '../ui/Button';
import { buttonStyles } from '../ui/buttonStyles';
import { DuskScene } from '../visual/DuskScene';

interface HeroSectionProps {
  onLaunchDashboard: () => void;
}

const CAPABILITIES = [
  { label: 'NASA FIRMS VIIRS', icon: Satellite, tone: 'text-gold' },
  { label: 'ONNX camera inference', icon: Cpu, tone: 'text-coral' },
  { label: 'India geospatial context', icon: MapPinned, tone: 'text-rose' },
  { label: 'Human-reviewed alerts', icon: ShieldCheck, tone: 'text-mint' },
];

function riseStyle(delay: number): CSSProperties {
  return { '--rise-delay': `${delay}ms` } as CSSProperties;
}

export function HeroSection({ onLaunchDashboard }: HeroSectionProps) {
  const heroRef = useHeroParallax<HTMLElement>();

  return (
    <section
      ref={heroRef}
      id="top"
      aria-labelledby="hero-heading"
      className="hero-scene relative isolate flex min-h-[100svh] items-center overflow-hidden bg-canvas pb-24 pt-32 sm:pt-36 lg:pb-28 lg:pt-40"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-20">
        <DuskScene variant="hero" />
      </div>
      <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0 -z-10" />
      <div
        aria-hidden="true"
        className="landing-contour pointer-events-none absolute inset-0 -z-10 opacity-50"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-10">
        <div className="max-w-[48rem]">
          <div
            className="hero-rise inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-sun/25 bg-[#180b24]/55 px-3 py-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-sun shadow-[inset_0_1px_0_rgba(255,241,226,0.12)] backdrop-blur-md sm:px-3.5 sm:text-[11px] sm:tracking-[0.2em]"
            style={riseStyle(80)}
          >
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="ambient-ping absolute inline-flex h-full w-full rounded-full bg-coral" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-sun shadow-[0_0_10px_rgba(255,227,163,0.95)]" />
            </span>
            Multi-source fire intelligence · India
          </div>

          <h1
            id="hero-heading"
            className="hero-rise mt-7 font-display text-[clamp(2.55rem,5.9vw,5.4rem)] font-semibold leading-[0.96] tracking-[-0.045em] text-ink [text-shadow:0_2px_34px_rgba(17,8,23,0.5)]"
            style={riseStyle(160)}
          >
            <span className="block">See the Signal.</span>
            <span className="text-dusk-gradient mt-1.5 block pb-2 leading-[1.02]">
              Protect What Matters.
            </span>
          </h1>

          <p
            className="hero-rise mt-6 max-w-[37rem] text-pretty text-base leading-7 text-[#f8e4da] [text-shadow:0_1px_18px_rgba(17,8,23,0.55)] sm:mt-7 sm:text-lg sm:leading-8"
            style={riseStyle(270)}
          >
            AMBER brings together satellite observations, geospatial intelligence and AI-powered
            detection to support earlier awareness and informed wildfire response.
          </p>

          <div
            className="hero-rise mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
            style={riseStyle(360)}
          >
            <Button size="lg" onClick={onLaunchDashboard} className="w-full sm:w-auto">
              Launch Dashboard
              <ArrowRight
                aria-hidden="true"
                className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1"
              />
            </Button>
            <a
              href="#platform"
              className={buttonStyles({
                variant: 'secondary',
                size: 'lg',
                className: 'w-full sm:w-auto',
              })}
            >
              Explore Platform
              <ArrowDown
                aria-hidden="true"
                className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:translate-y-0.5"
              />
            </a>
          </div>

          <div
            className="hero-rise relative mt-11 max-w-3xl sm:mt-14"
            style={riseStyle(470)}
          >
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#170b24]/60 p-4 shadow-[0_24px_60px_-40px_rgba(6,2,12,0.95),inset_0_1px_0_rgba(255,241,226,0.08)] backdrop-blur-md sm:p-5">
              <span
                aria-hidden="true"
                className="hero-rule absolute inset-x-0 top-0 h-px origin-left bg-gradient-to-r from-sun/80 via-rose/70 to-transparent"
                style={riseStyle(520)}
              />
              <ul className="grid grid-cols-2 gap-x-5 gap-y-3.5 sm:grid-cols-4">
                {CAPABILITIES.map(({ label, icon: Icon, tone }) => (
                  <li key={label} className="flex items-center gap-2.5">
                    <Icon aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${tone}`} />
                    <span className="text-xs font-medium leading-4 text-ink/85">{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
