import { useState } from 'react';
import { Globe, Menu, Settings, X } from 'lucide-react';
import { COPY, Language } from '../config/projectConfig';

interface NavbarProps {
  lang: Language;
  onToggleLang: () => void;
  onOpenMediaLoader: () => void;
  customMediaCount: number;
  onJumpTo3D: () => void;
}

export function Navbar({
  lang,
  onToggleLang,
  onOpenMediaLoader,
  customMediaCount,
  onJumpTo3D,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: '#hero-installation', label: COPY.nav.overview[lang], onClick: undefined },
    {
      href: '#himo9-3d',
      label: COPY.nav.panel3d[lang],
      onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
        e.preventDefault();
        setMobileOpen(false);
        onJumpTo3D();
      },
    },
    { href: '#engineering-dashboard', label: COPY.nav.engineering[lang], onClick: undefined },
    { href: '#impact-savings', label: COPY.nav.impact[lang], onClick: undefined },
    { href: '#architectural-showcase', label: COPY.nav.architecture[lang], onClick: undefined },
    { href: '#canopy-3d-space', label: COPY.nav.explorer3d[lang], onClick: undefined },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-40 border-b border-white/10 bg-[#070B14]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#hero-installation"
          className="font-display text-base sm:text-lg font-semibold tracking-tight text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          {COPY.brand[lang]}
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary Navigation'}
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-300"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={link.onClick}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-amber-400/70"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Language Toggle + Subtle Media Loader Gear */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'en' ? 'Switch language to Arabic' : 'التبديل إلى اللغة الإنجليزية'}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:border-amber-400/50 hover:bg-amber-500/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Globe className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMediaLoader}
            aria-label={COPY.nav.mediaLoader[lang]}
            title={COPY.nav.mediaLoader[lang]}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            {customMediaCount > 0 && (
              <span className="sr-only">
                {customMediaCount} custom files loaded
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 transition-colors shrink-0"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label={lang === 'ar' ? 'قائمة الجوال' : 'Mobile Navigation'}
          className="lg:hidden border-t border-white/10 bg-[#070B14]/95 px-6 py-4"
        >
          <div className="flex flex-col gap-3">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  if (link.onClick) {
                    link.onClick(e);
                  } else {
                    setMobileOpen(false);
                  }
                }}
                className="py-2 text-sm font-medium text-slate-200 hover:text-amber-400 transition-colors"
              >
                {link.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
