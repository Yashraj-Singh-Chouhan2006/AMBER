import { Cpu, Layers3, MonitorPlay } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Reveal } from '../ui/Reveal';
import { SectionHeading } from '../ui/SectionHeading';
import { handleSpotlightMove } from '../ui/spotlight';
import { RidgeDivider } from '../visual/RidgeDivider';

interface TechItem {
  name: string;
  detail: string;
  dotClassName?: string;
}

interface TechGroup {
  title: string;
  eyebrow: string;
  icon: LucideIcon;
  iconClassName: string;
  lineClassName: string;
  glowClassName: string;
  items: TechItem[];
}

const TECH_GROUPS: TechGroup[] = [
  {
    title: 'Interface',
    eyebrow: 'Front end',
    icon: MonitorPlay,
    iconClassName: 'border-coral/30 bg-coral/10 text-coral',
    lineClassName: 'via-coral/70',
    glowClassName: 'hover:shadow-[0_30px_80px_-42px_rgba(255,107,94,0.5)]',
    items: [
      {
        name: 'React 19',
        detail: 'Component-driven operational interface.',
      },
      {
        name: 'TypeScript',
        detail: 'Typed contracts across pages and API responses.',
      },
      {
        name: 'Vite',
        detail: 'Development server and production bundling.',
      },
      {
        name: 'Tailwind CSS 4',
        detail: 'Semantic design tokens, responsive layout and motion.',
      },
      {
        name: 'Lucide React',
        detail: 'Consistent interface iconography.',
      },
    ],
  },
  {
    title: 'Geospatial',
    eyebrow: 'Mapping',
    icon: Layers3,
    iconClassName: 'border-rose/30 bg-rose/10 text-rose',
    lineClassName: 'via-rose/70',
    glowClassName: 'hover:shadow-[0_30px_80px_-42px_rgba(255,79,139,0.5)]',
    items: [
      {
        name: 'Leaflet',
        detail: 'Layer toggles, zoom-aware clustering, markers, popups and tooltips.',
      },
      {
        name: 'Esri World Dark Gray',
        detail: 'Default low-light basemap for operational context.',
      },
      {
        name: 'OpenStreetMap',
        detail: 'Standard and dark-filtered basemap alternatives.',
      },
    ],
  },
  {
    title: 'Intelligence & services',
    eyebrow: 'Data & inference',
    icon: Cpu,
    iconClassName: 'border-mint/30 bg-mint/10 text-mint',
    lineClassName: 'via-mint/70',
    glowClassName: 'hover:shadow-[0_30px_80px_-42px_rgba(118,215,190,0.42)]',
    items: [
      {
        name: 'FastAPI',
        detail: 'REST API for dashboard data, ingestion and workflow actions.',
      },
      {
        name: 'ONNX Runtime',
        detail: 'Configured computer-vision inference on uploaded camera frames.',
      },
      {
        name: 'NASA FIRMS VIIRS',
        detail: 'Source of satellite thermal anomaly observations.',
        dotClassName: 'bg-gold shadow-[0_0_8px_rgba(231,169,59,0.8)]',
      },
    ],
  },
];

export function TechnologyOverview() {
  return (
    <section
      id="technology"
      aria-labelledby="technology-heading"
      className="relative overflow-hidden bg-canvas"
    >
      <RidgeDivider className="relative z-10 text-[#1c0d2b]" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-1/4 h-[30rem] w-[30rem] rounded-full bg-coral/[0.06] blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="landing-contour landing-contour-soft pointer-events-none absolute inset-0 opacity-45"
      />

      <div className="relative z-10 mx-auto max-w-[1320px] px-5 pb-24 pt-12 sm:px-8 sm:pb-28 sm:pt-14 lg:px-10 lg:pb-36 lg:pt-16">
        <Reveal variant="soft">
          <SectionHeading
            eyebrow="05 — Technology"
            titleId="technology-heading"
            title={
              <>
                A focused stack.{' '}
                <span className="text-ink-muted">Nothing ornamental.</span>
              </>
            }
            description="Every layer has a clear job — from the interface that renders evidence to the geospatial canvas, service API, and inference runtime behind it."
          />
        </Reveal>

        <div className="mt-14 grid gap-4 lg:mt-16 lg:grid-cols-3 lg:gap-5">
          {TECH_GROUPS.map((group, index) => {
            const Icon = group.icon;

            return (
              <Reveal key={group.title} delay={index * 90} className="h-full">
                <article
                  onPointerMove={handleSpotlightMove}
                  className={`spotlight-card group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line/80 bg-gradient-to-b from-surface/85 via-surface/50 to-chrome/60 p-6 transition-[translate,border-color,box-shadow] duration-500 ease-out-expo hover:-translate-y-1 hover:border-line-strong sm:p-7 ${group.glowClassName}`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-60 transition-opacity duration-500 group-hover:opacity-100 ${group.lineClassName}`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full border border-sun/10 bg-[radial-gradient(circle_at_40%_62%,rgba(255,227,163,0.18),transparent_62%)] transition-transform duration-700 ease-out-expo group-hover:-translate-y-1.5"
                  />

                  <div className="relative flex items-start justify-between gap-4">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-[translate,scale] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${group.iconClassName}`}
                    >
                      <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
                    </span>
                    <span
                      aria-hidden="true"
                      className="select-none font-display text-[3.4rem] font-semibold leading-none tracking-[-0.04em] text-ink/[0.13] transition-colors duration-500 group-hover:text-ink/[0.22]"
                    >
                      0{index + 1}
                    </span>
                  </div>

                  <p className="relative mt-6 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-ink-faint">
                    {group.eyebrow}
                  </p>
                  <h3 className="relative mt-2 font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
                    {group.title}
                  </h3>

                  <ul className="relative mt-6 flex flex-1 flex-col gap-4">
                    {group.items.map((item) => (
                      <li key={item.name} className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
                            item.dotClassName ?? 'bg-sun/75'
                          }`}
                        />
                        <div>
                          <p className="text-sm font-medium text-ink">{item.name}</p>
                          <p className="mt-0.5 text-xs leading-5 text-ink-muted">{item.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
