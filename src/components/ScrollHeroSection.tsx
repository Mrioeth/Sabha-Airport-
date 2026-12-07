import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { COPY, Language } from '../config/projectConfig';
import {
  computeHeroPhaseState,
  HeroPhaseState,
  lerpDamped,
} from '../utils/scrollPhases';
import { HiMo9Panel3D } from './HiMo9Panel3D';

interface ScrollHeroSectionProps {
  lang: Language;
  heroVideoUrl: string;
  frontTextureUrl: string;
  backTextureUrl: string;
  sectionRef: React.RefObject<HTMLElement | null>;
}

export function ScrollHeroSection({
  lang,
  heroVideoUrl,
  frontTextureUrl,
  backTextureUrl,
  sectionRef,
}: ScrollHeroSectionProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [heroState, setHeroState] = useState<HeroPhaseState>(() =>
    computeHeroPhaseState(0)
  );
  const [videoDuration, setVideoDuration] = useState<number>(0);

  // Smooth rAF interpolation state for Apple-grade lag-free scroll scrubbing
  const targetScrollProgressRef = useRef(0);
  const smoothScrollProgressRef = useRef(0);

  useEffect(() => {
    let rafId = 0;
    let lastTimestamp = performance.now();

    const computeScrollProgress = () => {
      const section = sectionRef.current;
      if (!section) return 0;
      const rect = section.getBoundingClientRect();
      const scrollableDistance = Math.max(1, section.offsetHeight - window.innerHeight);
      const scrolled = -rect.top;
      return Math.min(1, Math.max(0, scrolled / scrollableDistance));
    };

    const onScrollOrResize = () => {
      targetScrollProgressRef.current = computeScrollProgress();
    };

    onScrollOrResize();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;

      const target = targetScrollProgressRef.current;
      const current = smoothScrollProgressRef.current;
      const next =
        Math.abs(target - current) < 0.0004
          ? target
          : lerpDamped(current, target, 10, dt);

      const stateChanged = Math.abs(next - current) > 0.0002 || next !== current;
      if (stateChanged) {
        smoothScrollProgressRef.current = next;
      }

      const computed = computeHeroPhaseState(smoothScrollProgressRef.current);
      if (stateChanged) {
        setHeroState(computed);
      }

      // Lock playback paused and scrub strictly on scroll (2% -> 45% mapped linearly to 0 -> duration)
      const video = videoRef.current;
      if (video && video.readyState >= 2 && Number.isFinite(video.duration) && video.duration > 0) {
        if (!video.paused) {
          video.pause();
        }
        const targetTime =
          computed.videoProgress <= 0
            ? 0.001
            : Math.min(video.duration, Math.max(0.001, computed.videoProgress * video.duration));

        if (Math.abs(video.currentTime - targetTime) > 0.015) {
          try {
            video.currentTime = targetTime;
          } catch {
            // Ignore seek errors while media buffer warms
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [sectionRef]);

  const jumpToProgress = (targetProgress: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const sectionTop = section.getBoundingClientRect().top + window.scrollY;
    const scrollableDistance = Math.max(1, section.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: sectionTop + scrollableDistance * targetProgress,
      behavior: 'smooth',
    });
  };

  const progressPercent = Math.round(heroState.progress * 100);

  return (
    <section
      id="hero-installation"
      ref={sectionRef}
      data-testid="scroll-hero-section"
      data-hero-phase={heroState.phase}
      className="relative h-[400vh] w-full bg-[#070B14]"
    >
      {/* Anchor marker for deep-linking to Phase 3 */}
      <div id="himo9-3d" className="pointer-events-none absolute top-[76%] inset-x-0 h-px" />

      {/* Sticky 100vh Viewport */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#070B14]">
        {/* PHASE 1 & 2 LAYER: Scroll-Scrubbed Aerial Canopy Installation Video */}
        <div
          className="absolute inset-0 will-change-transform"
          style={{
            transform: `scale(${heroState.videoScale.toFixed(4)})`,
            opacity: heroState.videoOpacity,
            pointerEvents: heroState.videoOpacity > 0.05 ? 'auto' : 'none',
          }}
        >
          <video
            key={heroVideoUrl}
            ref={videoRef}
            src={heroVideoUrl}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setVideoDuration(v.duration || 0);
              v.pause();
              const currentState = computeHeroPhaseState(smoothScrollProgressRef.current);
              const initialTime =
                currentState.videoProgress <= 0
                  ? 0.001
                  : Math.min(v.duration || 0, Math.max(0.001, currentState.videoProgress * (v.duration || 0)));
              try {
                v.currentTime = initialTime;
              } catch {
                // Ignore if seekable range is still initializing
              }
            }}
            className="h-full w-full object-cover"
          />

          {/* Measured Contrast Scrim — fades completely from 0% to 6% scroll for unobstructed video */}
          <div
            data-testid="hero-contrast-scrim"
            className="pointer-events-none absolute inset-0 will-change-[opacity]"
            style={{ opacity: heroState.heroScrimOpacity }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/45 to-[#070B14]/60" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#070B14]/80 via-[#070B14]/25 to-transparent" />
          </div>
        </div>

        {/* PHASE 1 FLOATING EXECUTIVE TITLE OVERLAY (fades 0% -> 6% with -24px lift) */}
        <div
          data-testid="hero-title-overlay"
          className="absolute inset-0 z-10 flex flex-col justify-end pb-24 sm:pb-28 will-change-[opacity,transform]"
          style={{
            opacity: heroState.heroTitleOpacity,
            transform: `translate3d(0, ${heroState.heroTitleTranslateY.toFixed(2)}px, 0)`,
            pointerEvents: heroState.heroTitleInteractive ? 'auto' : 'none',
            visibility: heroState.heroTitleOpacity <= 0.005 ? 'hidden' : 'visible',
          }}
        >
          <div className="pointer-events-none mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs sm:text-sm font-medium text-amber-400 tracking-wide">
                {COPY.hero.kicker[lang]}
              </p>
              <h1 className="mt-3 font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.12] tracking-tight text-white">
                {COPY.hero.title[lang]}
              </h1>
              <p className="mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-200">
                {COPY.hero.subtitle[lang]}
              </p>

              {/* Key Headline Figures Strip (clean unboxed metadata with typographic separators) */}
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm font-medium text-slate-200">
                <span className="font-mono-num text-amber-300 font-semibold">3,810</span>
                <span className="text-slate-300">LONGi Hi-MO 9</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-num text-amber-300 font-semibold">2.8 MWh</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-num text-cyan-300 font-semibold">2 MWh</span>
                <span className="text-slate-300">
                  {lang === 'ar' ? 'محول طاقة' : 'Inverter'}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-num text-cyan-300 font-semibold">8 MWh</span>
                <span className="text-slate-300">
                  {lang === 'ar' ? 'وحدة تخزين' : 'BESS'}
                </span>
              </div>

              {/* Scroll to Install Cue */}
              <div className="mt-8 inline-flex items-center gap-3 text-xs font-semibold text-amber-300">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-400/40 bg-amber-500/15">
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>{COPY.hero.scrollCue[lang]}</span>
              </div>
            </div>
          </div>
        </div>

        {/* PHASE 2 TRANSITION INTERLUDE OVERLAY */}
        <div
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center"
          style={{ opacity: heroState.transitionOverlayOpacity }}
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-cyan-400">
              {COPY.hero.phases.p2[lang]}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              {COPY.hero.transitionTitle[lang]}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300">
              {COPY.hero.transitionSub[lang]}
            </p>
          </div>
        </div>

        {/* PHASE 3 LAYER: Interactive 3D LONGi Hi-MO 9 Panel Studio */}
        <div
          className="absolute inset-0 z-10 transition-opacity duration-200"
          style={{
            opacity: heroState.studioOpacity,
            pointerEvents: heroState.is3DInteractive ? 'auto' : 'none',
          }}
        >
          <HiMo9Panel3D
            lang={lang}
            frontTextureUrl={frontTextureUrl}
            backTextureUrl={backTextureUrl}
            isActive={heroState.is3DInteractive}
          />
        </div>

        {/* SLEEK PHASE & SCRUB PROGRESS HUD (Top-Right / Top-Left in RTL, stays out of center 3D viewport) */}
        <div className="pointer-events-none absolute top-20 inset-x-0 z-20 mx-auto flex max-w-7xl justify-end px-4 sm:px-6 lg:px-8">
          <div className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-white/10 bg-[#070B14]/85 px-3.5 py-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-4 text-[11px] font-medium">
              <span className="text-slate-300">
                {heroState.phase === 1
                  ? COPY.hero.phases.p1[lang]
                  : heroState.phase === 2
                  ? COPY.hero.phases.p2[lang]
                  : COPY.hero.phases.p3[lang]}
              </span>
              <span className="font-mono-num font-semibold text-amber-400">
                {progressPercent}%
              </span>
            </div>

            {/* Linear Progress Bar */}
            <div className="h-1 w-44 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-cyan-400 transition-[width] duration-75"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Direct Presentation Phase Jump Buttons */}
            <div className="flex items-center gap-1 pt-0.5">
              {[
                { phase: 1 as const, label: '01', target: 0.15, aria: COPY.hero.phases.p1[lang] },
                { phase: 2 as const, label: '02', target: 0.56, aria: COPY.hero.phases.p2[lang] },
                { phase: 3 as const, label: '03', target: 0.88, aria: COPY.hero.phases.p3[lang] },
              ].map((item) => {
                const active = heroState.phase === item.phase;
                return (
                  <button
                    key={item.phase}
                    type="button"
                    onClick={() => jumpToProgress(item.target)}
                    aria-label={item.aria}
                    className={`flex-1 rounded px-2 py-1 font-mono-num text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {heroState.phase === 1 && videoDuration > 0 && (
              <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                <span>{(heroState.videoProgress * videoDuration).toFixed(1)}s</span>
                <span>{videoDuration.toFixed(1)}s</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
