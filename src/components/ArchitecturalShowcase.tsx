import { useState } from 'react';
import { Film, Play, Pause, Upload, Volume2, VolumeX } from 'lucide-react';
import { BUNDLED_ASSETS, COPY, Language } from '../config/projectConfig';

interface ArchitecturalShowcaseProps {
  lang: Language;
  groundVideoUrl: string | null;
  aerialVideoUrl: string;
  onOpenMediaLoader: () => void;
}

type ShowcaseTab = 'aerial' | 'ground' | 'hardware';

export function ArchitecturalShowcase({
  lang,
  groundVideoUrl,
  aerialVideoUrl,
  onOpenMediaLoader,
}: ArchitecturalShowcaseProps) {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('aerial');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);

  const togglePlayState = (videoEl: HTMLVideoElement | null) => {
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoEl.pause();
      setIsPlaying(false);
    }
  };

  return (
    <section
      id="architectural-showcase"
      className="relative border-t border-white/10 bg-[#090E1A] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header & Perspective Switcher */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-semibold text-cyan-400">
              {COPY.architecture.kicker[lang]}
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {COPY.architecture.title[lang]}
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
              {COPY.architecture.subtitle[lang]}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={lang === 'ar' ? 'منظور العرض المعماري' : 'Architectural Views'}
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#070B14] p-1 self-start lg:self-auto"
          >
            {(
              [
                { id: 'aerial', label: COPY.architecture.tabs.aerial[lang] },
                { id: 'ground', label: COPY.architecture.tabs.ground[lang] },
                { id: 'hardware', label: COPY.architecture.tabs.hardware[lang] },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Cinematic Split Grid */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
          {/* Primary 16:9 Cinema Stage */}
          <div className="lg:col-span-8 flex flex-col">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#070B14]">
              {activeTab === 'aerial' && (
                <>
                  <video
                    key={aerialVideoUrl}
                    id="aerial-showcase-video"
                    src={aerialVideoUrl}
                    autoPlay
                    loop
                    muted={isMuted}
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#070B14]/90 to-transparent" />
                  <div className="absolute bottom-4 inset-x-4 flex items-center justify-between gap-4">
                    <div className="text-xs text-slate-200">
                      <span className="font-semibold text-white">
                        {COPY.architecture.tabs.aerial[lang]}
                      </span>
                      <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
                      <span className="font-mono-num text-slate-400">/media/001-2.mp4</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          togglePlayState(
                            document.getElementById('aerial-showcase-video') as HTMLVideoElement | null
                          )
                        }
                        aria-label={isPlaying ? 'Pause aerial video' : 'Play aerial video'}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#070B14]/80 text-white hover:border-amber-400/60 transition-colors"
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#070B14]/80 text-white hover:border-amber-400/60 transition-colors"
                      >
                        {isMuted ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'ground' &&
                (groundVideoUrl ? (
                  <>
                    <video
                      key={groundVideoUrl}
                      id="ground-showcase-video"
                      src={groundVideoUrl}
                      autoPlay
                      loop
                      muted={isMuted}
                      playsInline
                      controls
                      className="h-full w-full object-cover"
                    />
                  </>
                ) : (
                  /* Crisp Architectural Y-Column Butterfly V-Roof Section Preview while awaiting 002-push-in.mp4 */
                  <div className="relative flex h-full w-full flex-col justify-between p-6 sm:p-10 architectural-grid">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-cyan-400">
                        {lang === 'ar'
                          ? 'مقطع هندسي · أعمدة Y متماثلة بزاوية 8°'
                          : 'Structural Section · 8° Butterfly V-Roof on Symmetric Y-Columns'}
                      </span>
                      <span className="font-mono-num">/media/002-push-in.mp4</span>
                    </div>

                    {/* Clean Architectural SVG Elevation of Symmetric Y-Column Carport */}
                    <svg
                      viewBox="0 0 800 250"
                      className="my-4 w-full max-h-52"
                      aria-hidden="true"
                    >
                      {/* Ground Asphalt Line */}
                      <line x1="40" y1="220" x2="760" y2="220" stroke="#334155" strokeWidth="2" />
                      {/* Symmetric Y-Column 1 */}
                      <g stroke="#64748B" strokeWidth="5" strokeLinecap="round" fill="none">
                        <line x1="220" y1="220" x2="220" y2="128" stroke="#475569" strokeWidth="10" />
                        <line x1="220" y1="132" x2="145" y2="82" stroke="#475569" strokeWidth="6" />
                        <line x1="220" y1="132" x2="295" y2="82" stroke="#475569" strokeWidth="6" />
                      </g>
                      {/* 8° V-Butterfly Solar Deck 1 */}
                      <line x1="75" y1="68" x2="220" y2="90" stroke="#F59E0B" strokeWidth="5" />
                      <line x1="220" y1="90" x2="365" y2="68" stroke="#F59E0B" strokeWidth="5" />
                      {/* Warm 3500K Under-Canopy LED Strip 1 */}
                      <line x1="155" y1="88" x2="285" y2="88" stroke="#FDE68A" strokeWidth="2.5" />

                      {/* Symmetric Y-Column 2 */}
                      <g stroke="#64748B" strokeWidth="5" strokeLinecap="round" fill="none">
                        <line x1="580" y1="220" x2="580" y2="128" stroke="#475569" strokeWidth="10" />
                        <line x1="580" y1="132" x2="505" y2="82" stroke="#475569" strokeWidth="6" />
                        <line x1="580" y1="132" x2="655" y2="82" stroke="#475569" strokeWidth="6" />
                      </g>
                      {/* 8° V-Butterfly Solar Deck 2 */}
                      <line x1="435" y1="68" x2="580" y2="90" stroke="#F59E0B" strokeWidth="5" />
                      <line x1="580" y1="90" x2="725" y2="68" stroke="#F59E0B" strokeWidth="5" />
                      {/* Warm 3500K Under-Canopy LED Strip 2 */}
                      <line x1="515" y1="88" x2="645" y2="88" stroke="#FDE68A" strokeWidth="2.5" />

                      {/* Angle Callout */}
                      <text x="220" y="54" textAnchor="middle" fill="#94A3B8" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        8° BUTTERFLY V-TILT · RAL 7016
                      </text>
                      <text x="580" y="54" textAnchor="middle" fill="#94A3B8" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        3500K LED · CLEAR DRIVE AISLE
                      </text>
                    </svg>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-white/10 pt-4">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {COPY.architecture.groundFallbackTitle[lang]}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {COPY.architecture.groundFallbackDesc[lang]}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenMediaLoader}
                        className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{COPY.architecture.loadVideoBtn[lang]}</span>
                      </button>
                    </div>
                  </div>
                ))}

              {activeTab === 'hardware' && (
                <div className="grid h-full w-full grid-cols-2 gap-px bg-white/10">
                  <div className="relative flex items-center justify-center bg-[#0B111E] p-6">
                    <img
                      src={BUNDLED_ASSETS.himo9Angle45}
                      alt="LONGi Hi-MO 9 45-degree module elevation"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto object-contain rounded-lg"
                    />
                    <span className="absolute bottom-3 start-3 text-xs font-medium text-slate-300 bg-[#070B14]/85 px-2.5 py-1 rounded">
                      {lang === 'ar' ? 'منظور اللوح 45°' : 'Hi-MO 9 · 45° Profile'}
                    </span>
                  </div>
                  <div className="relative flex items-center justify-center bg-[#0B111E] p-6">
                    <img
                      src={BUNDLED_ASSETS.himo9FrameMacro}
                      alt="LONGi Hi-MO 9 35mm anodized aluminum corner frame macro detail"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto object-contain rounded-lg"
                    />
                    <span className="absolute bottom-3 start-3 text-xs font-medium text-slate-300 bg-[#070B14]/85 px-2.5 py-1 rounded">
                      {lang === 'ar' ? 'تفاصيل الإطار 35 ملم' : '35mm Anodized Frame Corner'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Architectural Specifications Column */}
          <div className="lg:col-span-4 flex flex-col justify-between glass-panel rounded-2xl p-6">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white">
                  {lang === 'ar' ? 'المواصفات المعمارية المعتمدة' : 'Architectural Specification'}
                </h3>
                <Film className="h-4 w-4 text-amber-400" aria-hidden="true" />
              </div>

              <dl className="mt-6 divide-y divide-white/10">
                {COPY.architecture.specs.map((spec, idx) => (
                  <div key={idx} className="py-4 first:pt-0 last:pb-0">
                    <dt className="text-xs font-medium text-slate-400">
                      {spec.label[lang]}
                    </dt>
                    <dd className="mt-1.5 text-sm font-semibold text-white">
                      {spec.value[lang]}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Quick Secondary Preview Trigger */}
            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="text-xs leading-relaxed text-slate-400">
                {lang === 'ar'
                  ? 'يمكنك استبدال أي فيديو ميداني محلياً عبر محمّل الوسائط لتقديم عرض فوري أمام أصحاب القرار دون إنترنت.'
                  : 'Swap site renders locally at any time using the Media Loader for seamless offline executive presentations.'}
              </p>
              <button
                type="button"
                onClick={onOpenMediaLoader}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:border-amber-400/50 hover:bg-amber-500/10 transition-colors"
              >
                <Upload className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>{COPY.nav.mediaLoader[lang]}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
