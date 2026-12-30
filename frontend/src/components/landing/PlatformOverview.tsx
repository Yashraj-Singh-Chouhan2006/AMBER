import {
  Activity,
  GitMerge,
  MapPinned,
  Satellite,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Reveal } from '../ui/Reveal';
import { SectionHeading } from '../ui/SectionHeading';
import { handleSpotlightMove } from '../ui/spotlight';

type CapabilityTone = 'rose' | 'coral' | 'gold' | 'mint' | 'orchid' | 'sun';

interface Capability {
  index: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tone: CapabilityTone;
  tags: string[];
  span: string;
  wide?: boolean;
  motif?: boolean;
}

const TONE_CLASSES: Record<
  CapabilityTone,
  { icon: string; line: string; glow: string; motif: string; numeral: string }
> = {
  rose: {
    icon: 'border-rose/30 bg-rose/10 text-rose',
    line: 'via-rose/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(255,79,139,0.55)]',
    motif: 'text-rose/15',
    numeral: 'group-hover:text-rose/25',
  },
  coral: {
    icon: 'border-coral/30 bg-coral/10 text-coral',
    line: 'via-coral/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(255,107,94,0.55)]',
    motif: 'text-coral/15',
    numeral: 'group-hover:text-coral/25',
  },
  gold: {
    icon: 'border-gold/30 bg-gold/10 text-gold',
    line: 'via-gold/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(231,169,59,0.45)]',
    motif: 'text-gold/15',
    numeral: 'group-hover:text-gold/25',
  },
  mint: {
    icon: 'border-mint/30 bg-mint/10 text-mint',
    line: 'via-mint/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(118,215,190,0.42)]',
    motif: 'text-mint/14',
    numeral: 'group-hover:text-mint/25',
  },
  orchid: {
    icon: 'border-orchid/30 bg-orchid/10 text-orchid',
    line: 'via-orchid/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(215,155,255,0.45)]',
    motif: 'text-orchid/15',
    numeral: 'group-hover:text-orchid/25',
  },
  sun: {
    icon: 'border-sun/30 bg-sun/10 text-sun',
    line: 'via-sun/70',
    glow: 'hover:shadow-[0_30px_80px_-42px_rgba(255,227,163,0.45)]',
    motif: 'text-sun/14',
    numeral: 'group-hover:text-sun/25',
  },
};

const CAPABILITIES: Capability[] = [
  {
    index: '01',
    title: 'Satellite Intelligence',
    description:
      'Ingest NASA FIRMS VIIRS observations and examine thermal anomalies, fire radiative power, brightness temperature, confidence, and ingestion history in one traceable view.',
    icon: Satellite,
    tone: 'rose',
    tags: ['VIIRS', 'FRP', 'Ingestion'],
    span: 'sm:col-span-2 lg:col-span-7',
    motif: true,
  },
  {
    index: '02',
    title: 'Geospatial Monitoring',
    description:
      'Explore signals on an operational Leaflet map with layer toggles, zoom-aware clustering, basemap switching, inspectable markers, and an India bounds reset.',
    icon: MapPinned,
    tone: 'coral',
    tags: ['Leaflet', 'Live layers', 'India context'],
    span: 'sm:col-span-2 lg:col-span-5',
    motif: true,
  },
  {
    index: '03',
    title: 'Thermal Anomaly Analysis',
    description:
      'Read satellite hotspots as heat signatures with their measurements and provenance intact. A thermal anomaly is evidence to assess — not a confirmed wildfire.',
    icon: Activity,
    tone: 'gold',
    tags: ['Thermal anomalies', 'Telemetry'],
    span: 'sm:col-span-1 lg:col-span-4',
  },
  {
    index: '04',
    title: 'Computer Vision Detection',
    description:
      'Run configured ONNX Runtime inference on uploaded camera frames, inspect candidate smoke and fire boxes, and keep raw detector scores clearly labeled as uncalibrated.',
    icon: ScanSearch,
    tone: 'mint',
    tags: ['ONNX Runtime', 'Candidate boxes'],
    span: 'sm:col-span-1 lg:col-span-4',
  },
  {
    index: '05',
    title: 'Evidence Correlation',
    description:
      'Evaluate satellite and camera evidence across distance and time windows, then review provisional associations with their supporting measurements and chronological context.',
    icon: GitMerge,
    tone: 'orchid',
    tags: ['Space-time', 'Provisional links'],
    span: 'sm:col-span-2 lg:col-span-4',
  },
  {
    index: '06',
    title: 'Human-Reviewed Alerts',
    description:
      'Keep approval state and alert context visible in an operational queue. AMBER supports human judgment and never approves or dispatches alerts automatically.',
    icon: ShieldCheck,
    tone: 'sun',
    tags: ['Human approval', 'Review queue'],
    span: 'sm:col-span-2 lg:col-span-12',
    wide: true,
    motif: true,
  },
];

/** Small layered ridgeline motif used as a quiet illustration inside cards. */
function RidgeMotif({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 120"
      preserveAspectRatio="none"
      focusable="false"
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full transition-transform duration-700 ease-out-expo group-hover:-translate-y-1 ${className}`}
    >
      <path
        d="M0 92 L38 70 L74 82 L118 52 L156 76 L196 58 L236 84 L274 62 L320 80 L320 120 L0 120 Z"
        fill="currentColor"
        opacity="0.55"
      />
      <path
        d="M0 108 L52 92 L104 102 L156 82 L212 100 L268 88 L320 104 L320 120 L0 120 Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PlatformOverview() {
  return (
    <section
      id="platform"
      aria-labelledby="platform-heading"
      className="relative overflow-hidden bg-canvas py-24 sm:py-28 lg:py-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-[30rem] w-[30rem] rounded-full bg-rose/[0.07] blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-10 h-[26rem] w-[26rem] rounded-full bg-coral/[0.06] blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="landing-contour pointer-events-none absolute inset-0 opacity-45"
      />

      <div className="relative mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-10">
        <Reveal variant="soft">
          <SectionHeading
            eyebrow="01 — Platform overview"
            titleId="platform-heading"
            title={
              <>
                One operating picture,{' '}
                <span className="text-ink-muted">from orbit to field review.</span>
              </>
            }
            description="AMBER connects satellite observations, geospatial context, camera inference and human judgment in a single intelligence workflow built for India."
          />
        </Reveal>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-12 lg:gap-5">
          {CAPABILITIES.map((capability, index) => {
            const Icon = capability.icon;
            const tone = TONE_CLASSES[capability.tone];

            return (
              <Reveal
                key={capability.title}
                delay={Math.min(index * 70, 350)}
                variant="rise"
                className={`${capability.span} h-full`}
              >
                <article
                  onPointerMove={handleSpotlightMove}
                  className={`spotlight-card group relative flex h-full overflow-hidden rounded-2xl border border-line/80 bg-gradient-to-b from-surface/90 via-surface/55 to-chrome/65 p-6 transition-[translate,border-color,box-shadow] duration-500 ease-out-expo hover:-translate-y-1 hover:border-line-strong sm:p-7 ${
                    capability.wide
                      ? 'flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:p-8'
                      : 'flex-col'
                  } ${tone.glow}`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-7 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 ${tone.line}`}
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-5 top-2 select-none font-display text-[4.75rem] font-semibold leading-none tracking-[-0.05em] text-ink/[0.055] transition-[color,translate] duration-500 ease-out-expo group-hover:-translate-y-0.5 ${
                      capability.wide ? 'lg:right-8 lg:text-[6rem]' : ''
                    } ${tone.numeral}`}
                  >
                    {capability.index}
                  </span>

                  {capability.motif && (
                    <RidgeMotif
                      className={`${tone.motif} ${
                        capability.wide ? 'h-28 opacity-80' : 'h-20 opacity-70'
                      }`}
                    />
                  )}
                  {capability.wide && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-20 right-[18%] h-48 w-48 rounded-full bg-gradient-to-b from-sun via-peach to-coral opacity-[0.16] blur-[2px] transition-transform duration-700 ease-out-expo group-hover:-translate-y-2"
                    />
                  )}

                  <div
                    className={`relative z-10 ${
                      capability.wide
                        ? 'flex flex-col gap-5 sm:flex-row sm:items-start lg:max-w-3xl'
                        : 'flex flex-1 flex-col'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-[translate,scale,border-color] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${tone.icon}`}
                      >
                        <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
                      </span>
                      {!capability.wide && (
                        <span className="font-mono text-[11px] font-medium tracking-[0.22em] text-ink-faint transition-colors duration-300 group-hover:text-peach">
                          {capability.index}
                        </span>
                      )}
                    </div>

                    <div className={capability.wide ? 'flex-1' : 'flex flex-1 flex-col'}>
                      <h3
                        className={`font-display font-semibold tracking-[-0.025em] text-ink ${
                          capability.wide
                            ? 'text-2xl sm:text-[1.7rem]'
                            : capability.motif
                              ? 'mt-6 text-2xl sm:mt-8 sm:text-[1.65rem]'
                              : 'mt-6 text-xl'
                        }`}
                      >
                        {capability.title}
                      </h3>
                      <p
                        className={`mt-3 text-pretty text-sm leading-6 text-ink-muted ${
                          capability.wide ? 'max-w-2xl' : 'flex-1'
                        }`}
                      >
                        {capability.description}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`relative z-10 mt-6 flex flex-wrap gap-2 ${
                      capability.wide ? 'mt-0 shrink-0 lg:pr-12' : ''
                    }`}
                  >
                    {capability.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-white/[0.08] bg-white/[0.035] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted transition-colors duration-300 group-hover:border-white/[0.14] group-hover:text-ink"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
