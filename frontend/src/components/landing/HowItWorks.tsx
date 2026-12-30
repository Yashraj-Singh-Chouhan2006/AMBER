import {
  Database,
  Flame,
  GitMerge,
  MapPinned,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Reveal } from '../ui/Reveal';
import { SectionHeading } from '../ui/SectionHeading';
import { RidgeDivider } from '../visual/RidgeDivider';

interface WorkflowStep {
  number: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    number: '01',
    title: 'Ingest',
    description:
      'Bring in NASA FIRMS VIIRS observations from allowlisted datasets and route camera frames into the configured CV inference workflow.',
    icon: Database,
  },
  {
    number: '02',
    title: 'Detect',
    description:
      'Surface thermal anomalies and candidate smoke or fire detections. Each output keeps its measurements, source, and provenance attached.',
    icon: ScanSearch,
  },
  {
    number: '03',
    title: 'Map & Correlate',
    description:
      'Place signals in geographic context, then evaluate provisional satellite–camera associations across configured distance and time windows.',
    icon: GitMerge,
  },
  {
    number: '04',
    title: 'Review',
    description:
      'Operators inspect evidence, provenance, and alert state before acting. Human approval stays mandatory — nothing is auto-approved or dispatched.',
    icon: ShieldCheck,
  },
];

/** Terraced vertical offsets that step down the ridgeline on desktop. */
const STAGE_OFFSETS = ['lg:pt-0', 'lg:pt-6', 'lg:pt-12', 'lg:pt-[4.5rem]'];

const EVIDENCE_DISTINCTIONS: {
  label: string;
  description: string;
  icon: LucideIcon;
  iconClassName: string;
  dotClassName: string;
}[] = [
  {
    label: 'Thermal anomaly',
    description:
      'A satellite heat signature from VIIRS. It indicates elevated infrared radiance and is not, by itself, a confirmed wildfire.',
    icon: Flame,
    iconClassName: 'border-gold/30 bg-gold/10 text-gold',
    dotClassName: 'bg-gold',
  },
  {
    label: 'Candidate detection',
    description:
      'An unverified computer-vision output with a raw, uncalibrated score. It does not create an incident or alert automatically.',
    icon: ScanSearch,
    iconClassName: 'border-coral/30 bg-coral/10 text-coral',
    dotClassName: 'bg-coral',
  },
  {
    label: 'Incident record',
    description:
      'A distinct, mapped event in AMBER. Signals and candidate detections do not become incidents on their own.',
    icon: MapPinned,
    iconClassName: 'border-sun/30 bg-sun/10 text-sun',
    dotClassName: 'bg-sun',
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="relative overflow-hidden bg-[#1a0c28]"
    >
      <RidgeDivider className="relative z-10 text-canvas" />

      <div
        aria-hidden="true"
        className="landing-contour pointer-events-none absolute inset-0 opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-1/3 h-[28rem] w-[28rem] rounded-full bg-orchid/[0.06] blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-10 h-[24rem] w-[24rem] rounded-full bg-coral/[0.07] blur-[120px]"
      />

      <div className="relative z-10 mx-auto max-w-[1320px] px-5 pb-24 pt-10 sm:px-8 sm:pb-28 sm:pt-12 lg:px-10 lg:pb-36 lg:pt-14">
        <Reveal variant="soft">
          <SectionHeading
            eyebrow="02 — How AMBER works"
            titleId="how-it-works-heading"
            title={
              <>
                From raw observation{' '}
                <span className="text-ink-muted">to reviewed intelligence.</span>
              </>
            }
            description="Four connected stages turn satellite and camera signals into inspectable evidence — without blurring the line between a measurement and a conclusion."
          />
        </Reveal>

        <div className="relative mt-14 lg:mt-16">
          {/* Desktop ridge connector linking the four terraced stages */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 hidden h-[17rem] lg:block"
          >
            <svg
              viewBox="0 0 1200 272"
              preserveAspectRatio="none"
              className="h-full w-full"
              focusable="false"
            >
              <defs>
                <linearGradient id="stage-line" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#FFE3A3" />
                  <stop offset="48%" stopColor="#FF6B5E" />
                  <stop offset="100%" stopColor="#FF4F8B" />
                </linearGradient>
                <linearGradient id="stage-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF6B5E" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#FF6B5E" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M141 24 L447 48 L753 72 L1059 96 L1059 272 L141 272 Z"
                fill="url(#stage-fill)"
              />
              <path
                d="M141 24 L447 48 L753 72 L1059 96"
                fill="none"
                stroke="url(#stage-line)"
                strokeWidth="1.5"
                strokeDasharray="2 7"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <ol className="relative grid gap-10 lg:grid-cols-4 lg:gap-6">
            {WORKFLOW_STEPS.map((step, index) => {
              const Icon = step.icon;

              return (
                <li key={step.number} className="h-full">
                  <Reveal delay={index * 90} className="h-full">
                    <div
                      className={`group flex h-full gap-4 lg:flex-col lg:gap-0 ${STAGE_OFFSETS[index]}`}
                    >
                      <div className="flex shrink-0 flex-col items-center lg:items-start">
                        <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border border-sun/50 bg-[radial-gradient(circle_at_35%_30%,#fff6d8_0%,#ffd993_52%,#ff9d78_100%)] text-[#2a1320] shadow-[0_0_0_8px_rgba(26,12,40,0.92),0_0_36px_rgba(255,160,120,0.38)] transition-[scale,box-shadow] duration-500 ease-out-expo group-hover:scale-105 group-hover:shadow-[0_0_0_8px_rgba(26,12,40,0.92),0_0_46px_rgba(255,170,124,0.62)]">
                          <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
                        </span>
                        {index < WORKFLOW_STEPS.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="mt-2 w-px flex-1 bg-gradient-to-b from-rose/60 via-coral/30 to-transparent lg:hidden"
                          />
                        )}
                      </div>

                      <div className="flex flex-1 flex-col rounded-2xl border border-white/[0.07] bg-[#22122f]/70 p-5 backdrop-blur-sm transition-[translate,border-color,background-color,box-shadow] duration-500 ease-out-expo group-hover:-translate-y-1 group-hover:border-peach/30 group-hover:bg-[#291538]/85 group-hover:shadow-[0_28px_60px_-38px_rgba(255,107,94,0.55)] sm:p-6 lg:mt-6">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-peach/80">
                            Step {step.number}
                          </span>
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-coral/80 shadow-[0_0_10px_rgba(255,107,94,0.75)]"
                          />
                        </div>
                        <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.025em] text-ink sm:text-[1.4rem]">
                          {step.title}
                        </h3>
                        <p className="mt-3 text-pretty text-sm leading-6 text-ink-muted">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              );
            })}
          </ol>
        </div>

        <Reveal variant="soft" delay={280} className="mt-14 sm:mt-16">
          <div className="mb-4 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="h-px w-8 bg-gradient-to-r from-sun/80 to-coral/70"
            />
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-peach/90">
              Know what each signal means
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#140a1f]/80 shadow-[0_30px_70px_-50px_rgba(4,1,9,0.95)]">
            <span
              aria-hidden="true"
              className="block h-px bg-gradient-to-r from-transparent via-coral/60 to-transparent"
            />
            <div className="grid gap-px bg-white/[0.06] md:grid-cols-3">
              {EVIDENCE_DISTINCTIONS.map((item, index) => {
                const Icon = item.icon;

                return (
                  <Reveal
                    key={item.label}
                    variant="soft"
                    delay={80 + index * 80}
                    className="bg-[#1a0d28]"
                  >
                    <div className="group h-full p-5 transition-colors duration-300 hover:bg-[#22122f] sm:p-6">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 ${item.iconClassName}`}
                        >
                          <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        <h3 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                          {item.label}
                        </h3>
                        <span
                          aria-hidden="true"
                          className={`ml-auto h-1.5 w-1.5 rounded-full ${item.dotClassName}`}
                        />
                      </div>
                      <p className="mt-3 text-sm leading-6 text-ink-muted">{item.description}</p>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
