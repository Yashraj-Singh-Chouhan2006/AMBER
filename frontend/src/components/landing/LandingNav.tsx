import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useActiveSection } from '../../hooks/useActiveSection';
import { BrandMark } from '../ui/BrandMark';
import { Button } from '../ui/Button';

interface LandingNavProps {
  onLaunchDashboard: () => void;
}

const NAV_LINKS = [
  { label: 'Platform', href: '#platform' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Satellite Intelligence', href: '#satellite' },
  { label: 'AI Detection', href: '#ai-detection' },
  { label: 'Technology', href: '#technology' },
];

export function LandingNav({ onLaunchDashboard }: LandingNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const activeHref = useActiveSection();
  const elevated = scrolled || mobileOpen;
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 16);

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    menuRef.current?.querySelector<HTMLElement>('a[href], button')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        toggleRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const closeMobileMenu = () => setMobileOpen(false);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-500 ease-out-expo ${
        elevated
          ? 'bg-[#150a20]/82 shadow-[0_22px_54px_-34px_rgba(6,2,12,0.95)] backdrop-blur-xl'
          : 'bg-transparent shadow-none'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-coral/55 to-transparent transition-opacity duration-500 ${
          elevated ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="mx-auto flex h-[72px] max-w-[1320px] items-center justify-between gap-5 px-5 sm:px-8 lg:h-[76px] lg:px-10">
        <a
          href="#top"
          aria-label="AMBER — back to top"
          onClick={closeMobileMenu}
          className="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
        >
          <BrandMark />
        </a>

        <nav aria-label="Landing page sections" className="hidden items-center gap-0.5 lg:flex">
          {NAV_LINKS.map((link) => {
            const isActive = activeHref === link.href;

            return (
              <a
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'location' : undefined}
                className={`nav-link rounded-full px-3 py-2 text-[13px] font-medium transition-colors duration-300 hover:bg-white/[0.045] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun xl:px-3.5 ${
                  isActive ? 'is-active text-ink' : 'text-ink-muted'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden shrink-0 items-center lg:flex">
          <Button size="sm" onClick={onLaunchDashboard} className="px-4">
            Launch Dashboard
            <ArrowUpRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Button>
        </div>

        <button
          ref={toggleRef}
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="landing-mobile-menu"
          onClick={() => setMobileOpen((open) => !open)}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-sun/25 bg-[#1b0d28]/70 text-ink backdrop-blur-md transition-[background-color,border-color,scale,box-shadow] duration-300 hover:border-sun/55 hover:bg-[#2a1339]/80 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-sun lg:hidden"
        >
          <span
            aria-hidden="true"
            className="relative flex h-5 w-5 items-center justify-center"
          >
            <Menu
              aria-hidden="true"
              className={`absolute h-5 w-5 transition-[opacity,rotate,scale] duration-300 ease-out-expo ${
                mobileOpen ? 'rotate-90 scale-75 opacity-0' : 'rotate-0 scale-100 opacity-100'
              }`}
            />
            <X
              aria-hidden="true"
              className={`absolute h-5 w-5 transition-[opacity,rotate,scale] duration-300 ease-out-expo ${
                mobileOpen ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-75 opacity-0'
              }`}
            />
          </span>
        </button>
      </div>

      <div
        ref={menuRef}
        id="landing-mobile-menu"
        aria-hidden={!mobileOpen}
        data-open={mobileOpen ? 'true' : 'false'}
        className="mobile-menu grid overflow-hidden lg:hidden"
      >
        <div className="min-h-0">
          <nav
            aria-label="Mobile landing page sections"
            className="mobile-menu-panel relative mx-4 mb-3 overflow-hidden rounded-2xl border border-line/80 bg-[#170b24]/95 p-2 shadow-[0_28px_70px_-20px_rgba(4,1,9,0.9)] backdrop-blur-xl sm:mx-6"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-coral/80 to-transparent"
            />
            <div className="flex flex-col">
              {NAV_LINKS.map((link, index) => {
                const isActive = activeHref === link.href;

                return (
                  <a
                    key={link.href}
                    href={link.href}
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={closeMobileMenu}
                    aria-current={isActive ? 'location' : undefined}
                    style={{ '--menu-index': index } as CSSProperties}
                    className={`mobile-menu-link flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium hover:bg-white/[0.045] hover:pl-5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sun ${
                      isActive ? 'is-active bg-white/[0.05] text-ink' : 'text-ink-muted'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`h-1 w-1 rounded-full transition-colors duration-300 ${
                          isActive ? 'bg-sun shadow-[0_0_8px_rgba(255,227,163,0.9)]' : 'bg-line-strong'
                        }`}
                      />
                      {link.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-peach' : 'text-ink-faint'
                      }`}
                    >
                      0{index + 1}
                    </span>
                  </a>
                );
              })}
            </div>
            <div
              className="mobile-menu-cta mt-2 border-t border-line/70 p-2 pt-3"
              style={{ '--menu-index': NAV_LINKS.length } as CSSProperties}
            >
              <Button
                onClick={() => {
                  closeMobileMenu();
                  onLaunchDashboard();
                }}
                tabIndex={mobileOpen ? 0 : -1}
                className="h-12 w-full"
              >
                Launch Dashboard
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
