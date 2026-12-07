import { useRef, useState } from 'react';
import { MoveHorizontal, Upload } from 'lucide-react';
import { COPY, Language } from '../config/projectConfig';

interface NightRevealSectionProps {
  lang: Language;
  nightVideoUrl: string | null;
  aerialReferenceVideoUrl: string;
  onOpenMediaLoader: () => void;
}

export function NightRevealSection({
  lang,
  nightVideoUrl,
  aerialReferenceVideoUrl,
  onOpenMediaLoader,
}: NightRevealSectionProps) {
  const [splitPercent, setSplitPercent] = useState<number>(52);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateSplitFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.round(Math.min(100, Math.max(0, raw))));
  };

  return (
    <section
      id="night-reveal"
      className="relative border-t border-white/10 bg-[#050810] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs sm:text-sm font-semibold text-amber-400">
              {COPY.nightReveal.kicker[lang]}
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {COPY.nightReveal.title[lang]}
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
              {COPY.nightReveal.subtitle[lang]}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenMediaLoader}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:border-amber-400/50 hover:bg-amber-500/10 transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Upload className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>{COPY.nightReveal.loadNightVideoBtn[lang]}</span>
          </button>
        </div>

        {/* Media Slot: Plays night-reveal.mp4 if loaded, otherwise renders Interactive Dark vs. Lit Before/After Slider */}
        <div className="mt-10">
          {nightVideoUrl ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
              <video
                key={nightVideoUrl}
                src={nightVideoUrl}
                autoPlay
                loop
                muted
                playsInline
                controls
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-4 sm:p-5">
              {/* Interactive Comparison Viewport (always LTR geometry for predictable slider drag) */}
              <div
                ref={stageRef}
                dir="ltr"
                data-testid="night-comparison-stage"
                onPointerDown={(e) => {
                  draggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSplitFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!draggingRef.current) return;
                  updateSplitFromClientX(e.clientX);
                }}
                onPointerUp={(e) => {
                  draggingRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#04060c] cursor-ew-resize select-none touch-none"
              >
                {/* LAYER A (Right / Full Base): AFTER — 3500K Hybrid LED Illuminated Airport Parking Apron */}
                <div className="absolute inset-0">
                  <video
                    src={aerialReferenceVideoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      // Seek to completed canopy installation frame for accurate architectural base
                      const v = e.currentTarget;
                      v.pause();
                      if (Number.isFinite(v.duration) && v.duration > 0) {
                        v.currentTime = Math.max(0, v.duration - 0.15);
                      }
                    }}
                    className="h-full w-full object-cover"
                    style={{
                      filter: 'brightness(0.32) contrast(1.22) saturate(0.75) hue-rotate(192deg)',
                    }}
                  />

                  {/* Realistic Warm 3500K Under-Canopy Illumination Pools (SVG Architectural Light Overlay) */}
                  <svg
                    viewBox="0 0 1280 720"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <radialGradient id="warm3500k" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.88" />
                        <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.46" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                      <radialGradient id="terminalGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.42" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                      <linearGradient id="nightSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#050914" stopOpacity="0.82" />
                        <stop offset="32%" stopColor="#091326" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#070B14" stopOpacity="0.1" />
                      </linearGradient>
                    </defs>

                    <rect width="1280" height="720" fill="url(#nightSkyGrad)" />

                    {/* Soft Terminal Facade Glow */}
                    <ellipse cx="640" cy="248" rx="235" ry="44" fill="url(#terminalGlow)" />

                    {/* Left Wing Solar Canopy 3500K LED Spill Pools (soft diffused pools under each bay) */}
                    <ellipse cx="215" cy="368" rx="195" ry="44" fill="url(#warm3500k)" opacity="0.88" />
                    <ellipse cx="180" cy="452" rx="215" ry="52" fill="url(#warm3500k)" opacity="0.92" />
                    <ellipse cx="145" cy="548" rx="230" ry="58" fill="url(#warm3500k)" opacity="0.95" />

                    {/* Right Wing Solar Canopy 3500K LED Spill Pools */}
                    <ellipse cx="1060" cy="368" rx="195" ry="44" fill="url(#warm3500k)" opacity="0.88" />
                    <ellipse cx="1095" cy="452" rx="215" ry="52" fill="url(#warm3500k)" opacity="0.92" />
                    <ellipse cx="1130" cy="548" rx="230" ry="58" fill="url(#warm3500k)" opacity="0.95" />
                  </svg>

                  {/* After Label (respects active language RTL/LTR bidi ordering) */}
                  <div
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="pointer-events-none absolute top-4 right-4 rounded-lg border border-amber-400/40 bg-[#070B14]/88 px-3 py-1.5 text-xs font-semibold text-amber-300"
                  >
                    {COPY.nightReveal.afterLabel[lang]}
                  </div>
                </div>

                {/* LAYER B (Clipped Left): BEFORE — Unlit Dark Desert Parking Lot */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <video
                    src={aerialReferenceVideoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      v.pause();
                      v.currentTime = 0.05;
                    }}
                    className="h-full w-full object-cover"
                    style={{
                      filter: 'brightness(0.16) contrast(1.18) saturate(0.28) hue-rotate(205deg)',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#040711]/70 via-[#040711]/30 to-[#03050c]/75" />

                  {/* Before Label */}
                  <div
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="pointer-events-none absolute top-4 left-4 rounded-lg border border-white/15 bg-[#070B14]/90 px-3 py-1.5 text-xs font-semibold text-slate-300"
                  >
                    {COPY.nightReveal.beforeLabel[lang]}
                  </div>
                </div>

                {/* Vertical Divider & Tactile Drag Handle */}
                <div
                  className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-amber-400/90 shadow-[0_0_16px_rgba(245,158,11,0.7)]"
                  style={{ left: `${splitPercent}%` }}
                >
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border border-amber-300 bg-[#070B14]/95 text-amber-300 shadow-2xl">
                    <MoveHorizontal className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
              </div>

              {/* Accessible Range Slider + Quick Preset Controls */}
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 items-center gap-4">
                  <label
                    htmlFor="night-reveal-slider"
                    className="text-xs font-medium text-slate-400 whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'نسبة الإضاءة' : 'Reveal Split'}
                  </label>
                  <input
                    id="night-reveal-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label={COPY.nightReveal.sliderHint[lang]}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
                  />
                  <span className="font-mono-num text-xs font-semibold text-amber-400 w-10 text-end">
                    {splitPercent}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSplitPercent(92)}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    {COPY.nightReveal.presets.before[lang]}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitPercent(50)}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    {COPY.nightReveal.presets.split[lang]}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitPercent(8)}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
                  >
                    {COPY.nightReveal.presets.after[lang]}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
