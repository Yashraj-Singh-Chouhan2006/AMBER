import { Activity, Flame, Satellite, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import heroEarth from '../../assets/landing/hero-earth.webp';
import { Reveal } from '../ui/Reveal';
import { SectionHeading } from '../ui/SectionHeading';
import { RidgeDivider } from '../visual/RidgeDivider';

interface SatelliteFeature {
  title: string;
  description: string;
  icon: LucideIcon;
  iconClassName: string;
}

const SATELLITE_FEATURES: SatelliteFeature[] = [
  {
    title: 'VIIRS observations',
    description:
      'NASA FIRMS thermal detections normalized into inspectable satellite observation records with source metadata.',
    icon: Satellite,
    iconClassName: 'border-rose/30 bg-rose/10 text-rose',
  },
  {
    title: 'Fire Radiative Power',
    description:
      'Radiant heat output in megawatts, ready for averaging, peak analysis, bucket breakdowns, and filtering.',
    icon: Flame,
    iconClassName: 'border-gold/30 bg-gold/10 text-gold',
  },
  {
    title: 'Brightness temperature',
    description:
      'Thermal context from VIIRS brightness temperature measurements, kept alongside confidence and observation details.',
    icon: Activity,
    iconClassName: 'border-coral/30 bg-coral/10 text-coral',
  },
  {
    title: 'Traceable ingestion',
    description:
      'Allowlisted FIRMS files move through explicit ingestion runs, with row counts and outcomes recorded in history.',
    icon: Upload,
    iconClassName: 'border-mint/30 bg-mint/10 text-mint',
  },
];

const CONTEXT_SIGNALS = [
  'India boundary classification',
  'Confidence breakdown',
  'Ingestion run history',
];

const RIDGE_BASE_BACK =
  'M0 46 L120 32 L240 42 L360 24 L480 38 L600 28 L720 44 L840 26 L960 40 L1080 24 L1200 42 L1200 120 L0 120 Z';
const RIDGE_BASE_FRONT =
  'M0 76 L150 60 L300 74 L450 56 L600 76 L750 62 L900 78 L1050 60 L1200 74 L1200 120 L0 120 Z';

export function SatelliteShowcase() {
  return (
    <section
      id="satellite"
      aria-labelledby="satellite-heading"
      className="relative overflow-hidden bg-canvas"
    >
      <RidgeDivider className="relative z-10 text-[#1a0c28]" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-1/3 h-[34rem] w-[34rem] rounded-full bg-rose/[0.07] blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="landing-contour landing-contour-soft pointer-events-none absolute inset-0 opacity-50"
      />

      <div className="relative z-10 mx-auto grid max-w-[1320px] items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pb-28 sm:pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:px-10 lg:pb-36 lg:pt-16 xl:gap-20">
        <div>
          <Reveal variant="soft">
            <SectionHeading
              eyebrow="03 — Satellite Intelligence"
              titleId="satellite-heading"
              title={
                <>
                  See heat.{' '}
                  <span className="text-ink-muted">Understand its context.</span>
                </>
              }
              description="AMBER turns NASA FIRMS VIIRS observations into structured, inspectable records — with measurements, India-focused geography, and ingestion history kept alongside every signal."
            />
          </Reveal>

          <Reveal variant="soft" delay={80}>
            <div className="mt-7 flex flex-wrap gap-2">
              {CONTEXT_SIGNALS.map((signal) => (
                <span
                  key={signal}
                  className="inline-flex items-center gap-2 rounded-full border border-sun/15 bg-[#1d0f2b]/70 px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted transition-[translate,border-color,background-color,color] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-sun/40 hover:bg-[#251434] hover:text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-sun shadow-[0_0_8px_rgba(255,227,163,0.8)]"
                  />
                  {signal}
                </span>
              ))}
            </div>
          </Reveal>

          <div className="mt-8 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.07] shadow-[0_30px_70px_-52px_rgba(4,1,9,0.95)]">
            <div className="grid gap-px sm:grid-cols-2">
              {SATELLITE_FEATURES.map((feature, index) => {
                const Icon = feature.icon;

                return (
                  <Reveal
                    key={feature.title}
                    delay={140 + index * 70}
                    className="h-full bg-[#1a0d28]"
                  >
                    <article className="group flex h-full gap-3.5 p-4 transition-colors duration-300 hover:bg-[#22122f] sm:p-5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-[translate,scale] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${feature.iconClassName}`}
                      >
                        <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                      </span>
                      <div>
                        <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-ink">
                          {feature.title}
                        </h3>
                        <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-muted">
                          {feature.description}
                        </p>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </div>

          <Reveal variant="soft" delay={420}>
            <aside className="relative mt-5 flex gap-3 overflow-hidden rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 sm:p-5">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-sun via-gold to-transparent"
              />
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
                <Flame aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <p className="text-sm leading-6 text-ink-muted">
                <strong className="font-semibold text-ink">
                  A thermal anomaly is not a confirmed wildfire.
                </strong>{' '}
                VIIRS hotspots indicate elevated infrared radiance. AMBER keeps that distinction
                visible throughout the interface.
              </p>
            </aside>
          </Reveal>
        </div>

        <div className="relative mx-auto w-full max-w-[38rem] lg:mx-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-coral/[0.1] blur-[90px]"
          />
          <Reveal variant="zoom" delay={120}>
            <figure className="group relative overflow-hidden rounded-[30px] border border-line-strong/70 bg-gradient-to-b from-[#241234] to-[#140a1f] p-2.5 shadow-[0_45px_100px_-45px_rgba(0,0,0,0.95)] transition-[border-color,box-shadow] duration-700 ease-out-expo hover:border-sun/40 hover:shadow-[0_45px_110px_-42px_rgba(255,107,94,0.35)]">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-[#100718]">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgba(255,120,100,0.2),transparent_64%)]"
                />
                <div
                  aria-hidden="true"
                  className="landing-contour pointer-events-none absolute inset-0 opacity-70"
                />

                {/* Orbital arcs around the observation disc */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-[46%] aspect-square w-[88%] -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="ambient-orbit absolute inset-0 rounded-full border border-dashed border-sun/20" />
                  <div className="absolute inset-[12%] rounded-full border border-rose/20" />
                  <div className="ambient-orbit absolute inset-[24%] rounded-full border border-dashed border-sun/15 [animation-direction:reverse] [animation-duration:95s]" />
                </div>

                {/* Warm atmospheric halo */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-[46%] aspect-square w-[64%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,206,150,0.6)_0%,rgba(255,107,94,0.32)_46%,rgba(255,79,139,0.14)_66%,transparent_76%)] blur-2xl transition-transform duration-700 ease-out-expo group-hover:scale-105"
                />

                {/* Night-side observation disc */}
                <div className="absolute left-1/2 top-[46%] aspect-square w-[58%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full shadow-[0_0_0_1px_rgba(255,227,163,0.2),0_0_60px_rgba(255,140,110,0.38)] ring-1 ring-sun/45 transition-transform duration-700 ease-out-expo group-hover:scale-[1.035]">
                  <img
                    src={heroEarth}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full scale-[1.22] object-cover object-[56%_46%] opacity-90 contrast-[1.04] saturate-[0.86] transition-transform duration-[1400ms] ease-out-expo group-hover:scale-[1.3]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-gradient-to-t from-[#12081c]/85 via-transparent to-[#3a123f]/35"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full shadow-[inset_16px_12px_40px_rgba(255,170,130,0.3),inset_-18px_-14px_44px_rgba(8,3,14,0.78)] ring-1 ring-inset ring-sun/25"
                  />
                </div>

                {/* Ridgeline base grounds the disc behind the landscape */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 1200 120"
                  preserveAspectRatio="none"
                  focusable="false"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[24%] w-full"
                >
                  <path d={RIDGE_BASE_BACK} fill="#2c143b" />
                  <path d={RIDGE_BASE_FRONT} fill="#12081c" />
                </svg>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[18%] bg-gradient-to-t from-[#12081c] to-transparent"
                />

                {/* Thermal signal marker */}
                <div className="absolute left-[55%] top-[43%] -translate-x-1/2 -translate-y-1/2 transition-transform duration-700 ease-out-expo group-hover:scale-105">
                  <span
                    aria-hidden="true"
                    className="ambient-ping absolute -inset-3 rounded-full border border-gold/50"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -inset-6 rounded-full border border-gold/20"
                  />
                  <span className="relative flex h-5 w-5 items-center justify-center rounded-full border border-gold/70 bg-[#150a20]/75 shadow-[0_0_24px_rgba(255,196,110,0.4)]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-sun shadow-[0_0_10px_rgba(255,227,163,0.95)]"
                    />
                  </span>
                  <span className="absolute left-1/2 top-8 -translate-x-1/2 whitespace-nowrap rounded-md border border-gold/30 bg-[#150a20]/80 px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-sun backdrop-blur-md sm:left-8 sm:top-1/2 sm:-translate-x-0 sm:-translate-y-1/2">
                    Thermal signal preview
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="absolute left-4 top-4 h-4 w-4 border-l border-t border-sun/30"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-4 top-4 h-4 w-4 border-r border-t border-sun/30"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 left-4 h-4 w-4 border-b border-l border-sun/30"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 right-4 h-4 w-4 border-b border-r border-sun/30"
                />

                <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-sun/25 bg-[#150a20]/65 px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-sun backdrop-blur-md">
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-sun shadow-[0_0_8px_rgba(255,227,163,0.9)]"
                  />
                  Illustrative orbital view
                </div>
                <div className="absolute right-5 top-5 hidden rounded-full border border-white/10 bg-[#150a20]/55 px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink-muted backdrop-blur-md sm:block">
                  India · Earth at night
                </div>
              </div>

              <figcaption className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1 pt-3.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-faint">
                <span>Illustrative composite · Not a live data feed</span>
                <span className="text-peach/90">NASA SVS · Public domain</span>
              </figcaption>
            </figure>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
