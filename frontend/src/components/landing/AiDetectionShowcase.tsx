import { Cpu, Eye, FileSearch, TriangleAlert, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Reveal } from '../ui/Reveal';
import { SectionHeading } from '../ui/SectionHeading';
import { DuskScene } from '../visual/DuskScene';
import { RidgeDivider } from '../visual/RidgeDivider';

interface CvStep {
  title: string;
  description: string;
  icon: LucideIcon;
}

const CV_STEPS: CvStep[] = [
  {
    title: 'Upload frame',
    description:
      'Choose a supported camera image and review the selected file before running inference.',
    icon: Upload,
  },
  {
    title: 'Run inference',
    description:
      'The configured ONNX Runtime model returns bounding boxes, class labels, and raw detector scores for the frame.',
    icon: Cpu,
  },
  {
    title: 'Inspect candidates',
    description:
      'Candidate boxes overlay the image. Raw scores are uncalibrated detector outputs — not calibrated fire probabilities.',
    icon: Eye,
  },
  {
    title: 'Trace provenance',
    description:
      'Persisted camera detections stay separated by source and remain inspectable in the Event Provenance view.',
    icon: FileSearch,
  },
];

const BOX_CORNER_CLASSES = [
  '-left-px -top-px border-l-2 border-t-2',
  '-right-px -top-px border-r-2 border-t-2',
  '-bottom-px -left-px border-b-2 border-l-2',
  '-bottom-px -right-px border-b-2 border-r-2',
];

function CandidateBoxCorners({ toneClassName }: { toneClassName: string }) {
  return BOX_CORNER_CLASSES.map((corner) => (
    <span
      key={corner}
      aria-hidden="true"
      className={`absolute h-3 w-3 ${toneClassName} ${corner}`}
    />
  ));
}

export function AiDetectionShowcase() {
  return (
    <section
      id="ai-detection"
      aria-labelledby="ai-detection-heading"
      className="relative overflow-hidden bg-[#1c0d2b]"
    >
      <RidgeDivider className="relative z-10 text-canvas" />

      <div
        aria-hidden="true"
        className="landing-contour landing-contour-soft pointer-events-none absolute inset-0 opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/4 h-[30rem] w-[30rem] rounded-full bg-rose/[0.07] blur-[130px]"
      />

      <div className="relative z-10 mx-auto grid max-w-[1320px] items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pb-28 sm:pt-14 lg:grid-cols-[0.98fr_1.02fr] lg:gap-14 lg:px-10 lg:pb-36 lg:pt-16 xl:gap-20">
        <div className="relative order-2 mx-auto w-full max-w-[38rem] lg:order-1 lg:mx-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-coral/[0.1] blur-[90px]"
          />
          <Reveal variant="zoom" delay={100}>
            <figure className="group relative overflow-hidden rounded-[30px] border border-line-strong/70 bg-gradient-to-b from-[#241234] to-[#140a1f] p-2.5 shadow-[0_45px_100px_-45px_rgba(0,0,0,0.95)] transition-[border-color,box-shadow] duration-700 ease-out-expo hover:border-sun/40 hover:shadow-[0_45px_110px_-42px_rgba(255,79,139,0.32)]">
              <div className="relative">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-[#100718] transition-transform duration-[1200ms] ease-out-expo group-hover:scale-[1.012]">
                  <DuskScene variant="frame" />

                  <div
                    aria-hidden="true"
                    className="landing-contour pointer-events-none absolute inset-0 z-10 opacity-40"
                  />

                  {/* Soft atmospheric plumes around the candidate regions */}
                  <div
                    aria-hidden="true"
                    className="ambient-float pointer-events-none absolute left-[34%] top-[28%] z-10 h-[24%] w-[22%] rounded-full bg-sun/20 blur-2xl"
                  />
                  <div
                    aria-hidden="true"
                    className="ambient-float pointer-events-none absolute left-[49%] top-[47%] z-10 h-[18%] w-[15%] rounded-full bg-coral/25 blur-2xl [animation-delay:-3s]"
                  />

                  {/* Candidate · smoke */}
                  <div className="absolute left-[26%] top-[25%] z-20 h-[34%] w-[32%] rounded-[6px] border border-sun/90 bg-sun/[0.04] shadow-[0_0_28px_rgba(255,227,163,0.22)] transition-transform duration-700 ease-out-expo group-hover:-translate-y-0.5 sm:left-[32%] sm:top-[23%] sm:h-[37%] sm:w-[28%]">
                    <CandidateBoxCorners toneClassName="border-sun" />
                    <span className="absolute -top-5 left-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded bg-sun px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-[#2a1320] sm:-top-7 sm:px-2 sm:py-1 sm:text-[9px]">
                      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#2a1320]" />
                      Candidate · smoke
                    </span>
                  </div>

                  {/* Candidate · fire */}
                  <div className="absolute left-[49%] top-[50%] z-20 h-[20%] w-[18%] rounded-[6px] border border-coral bg-coral/[0.06] shadow-[0_0_26px_rgba(255,107,94,0.28)] transition-transform duration-700 ease-out-expo group-hover:translate-y-0.5 sm:left-[46%] sm:top-[50%] sm:h-[20%] sm:w-[15%]">
                    <CandidateBoxCorners toneClassName="border-coral" />
                    <span className="absolute -bottom-5 right-0 whitespace-nowrap rounded bg-coral px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-[#2a1320] sm:-bottom-7 sm:px-2 sm:py-1 sm:text-[9px]">
                      Candidate · fire
                    </span>
                  </div>

                  <span
                    aria-hidden="true"
                    className="absolute left-4 top-4 z-20 h-4 w-4 border-l border-t border-white/25"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-4 top-4 z-20 h-4 w-4 border-r border-t border-white/25"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-4 left-4 z-20 h-4 w-4 border-b border-l border-white/25"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-4 right-4 z-20 h-4 w-4 border-b border-r border-white/25"
                  />

                  <div className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-sun/25 bg-[#150a20]/65 px-2.5 py-1 font-mono text-[8px] font-medium uppercase tracking-[0.18em] text-sun backdrop-blur-md sm:left-5 sm:top-5 sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[9px]">
                    <span
                      aria-hidden="true"
                      className="h-1 w-1 rounded-full bg-sun shadow-[0_0_8px_rgba(255,227,163,0.9)]"
                    />
                    Illustrative camera frame
                  </div>

                  <div className="absolute inset-x-4 bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#12081c]/80 px-3.5 py-2.5 backdrop-blur-md">
                    <div className="flex items-center gap-2 font-mono text-[9px] font-medium uppercase tracking-[0.15em] text-ink-muted">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral" />
                      Smoke / fire candidate classes
                    </div>
                    <div className="rounded border border-gold/30 bg-gold/10 px-2 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.14em] text-sun">
                      Uncalibrated scores
                    </div>
                  </div>
                </div>

                <figcaption className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1 pt-3.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-faint">
                  <span>Illustrative frame · Not a real detection</span>
                  <span className="text-peach/90">Candidate boxes only</span>
                </figcaption>
              </div>
            </figure>
          </Reveal>
        </div>

        <div className="order-1 lg:order-2">
          <Reveal variant="soft">
            <SectionHeading
              eyebrow="04 — AI Detection"
              titleId="ai-detection-heading"
              title={
                <>
                  Camera evidence,{' '}
                  <span className="text-ink-muted">clearly framed.</span>
                </>
              }
              description="Upload a camera image to run the configured ONNX Runtime model, inspect candidate smoke and fire boxes, and trace persisted outputs back to their source and model."
            />
          </Reveal>

          <ol className="mt-8 space-y-5">
            {CV_STEPS.map((step, index) => {
              const Icon = step.icon;

              return (
                <li key={step.title}>
                  <Reveal variant="soft" delay={80 + index * 80}>
                    <div className="group flex gap-4">
                      <div className="flex shrink-0 flex-col items-center self-stretch">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-sun/45 bg-[radial-gradient(circle_at_35%_30%,#fff6d8_0%,#ffd993_55%,#ff9d78_100%)] text-[#2a1320] shadow-[0_0_0_6px_rgba(28,13,43,0.92),0_0_28px_rgba(255,160,120,0.3)] transition-[scale,box-shadow] duration-500 ease-out-expo group-hover:scale-105 group-hover:shadow-[0_0_0_6px_rgba(28,13,43,0.92),0_0_36px_rgba(255,170,124,0.55)]">
                          <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                        </span>
                        {index < CV_STEPS.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="mt-2 w-px flex-1 bg-gradient-to-b from-rose/60 via-coral/30 to-transparent"
                          />
                        )}
                      </div>
                      <div className="pb-1">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10px] font-medium tracking-[0.2em] text-peach/80">
                            0{index + 1}
                          </span>
                          <h3 className="font-display text-[1.1rem] font-semibold tracking-[-0.015em] text-ink">
                            {step.title}
                          </h3>
                        </div>
                        <p className="mt-1.5 text-sm leading-6 text-ink-muted">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              );
            })}
          </ol>

          <Reveal variant="soft" delay={430}>
            <aside className="relative mt-7 flex gap-3 overflow-hidden rounded-2xl border border-coral/25 bg-coral/[0.06] p-4 sm:p-5">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-coral via-rose to-transparent"
              />
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-coral/30 bg-coral/10 text-coral">
                <TriangleAlert aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <p className="text-sm leading-6 text-ink-muted">
                <strong className="font-semibold text-ink">
                  A candidate detection is not a confirmed incident.
                </strong>{' '}
                CV outputs are unverified evidence with raw, uncalibrated scores. They never
                auto-create incidents or alerts.
              </p>
            </aside>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
