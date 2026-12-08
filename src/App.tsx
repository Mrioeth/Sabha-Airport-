import { useEffect, useRef, useState } from 'react';
import {
  BUNDLED_ASSETS,
  COPY,
  Language,
  MediaSlotKey,
} from './config/projectConfig';
import { Navbar } from './components/Navbar';
import { ScrollHeroSection } from './components/ScrollHeroSection';
import { EngineeringDashboard } from './components/EngineeringDashboard';
import { ImpactSustainabilitySection } from './components/ImpactSustainabilitySection';
import { ArchitecturalShowcase } from './components/ArchitecturalShowcase';
import { CanopyExplorer3D } from './components/CanopyExplorer3D';
import {
  CustomMediaEntry,
  MediaLoaderDrawer,
} from './components/MediaLoaderDrawer';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [mediaDrawerOpen, setMediaDrawerOpen] = useState(false);
  const [customMedia, setCustomMedia] = useState<
    Partial<Record<MediaSlotKey, CustomMediaEntry>>
  >({});

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const customMediaRef = useRef(customMedia);
  customMediaRef.current = customMedia;

  // Dynamically sync <html dir="rtl|ltr" lang="ar|en"> and document title
  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    document.title =
      lang === 'ar'
        ? 'مطار سبها الدولي — مشروع المظلات الشمسية الهجينة'
        : 'Sebha International Airport — Hybrid Solar Carport';
  }, [lang]);

  // Revoke any created ObjectURLs on unmount
  useEffect(() => {
    return () => {
      Object.values(customMediaRef.current).forEach((entry) => {
        if (entry?.url) URL.revokeObjectURL(entry.url);
      });
    };
  }, []);

  const handleUploadFile = (slot: MediaSlotKey, file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setCustomMedia((prev) => {
      const existing = prev[slot];
      if (existing?.url) URL.revokeObjectURL(existing.url);
      return {
        ...prev,
        [slot]: { url: objectUrl, fileName: file.name },
      };
    });
  };

  const handleResetSlot = (slot: MediaSlotKey) => {
    setCustomMedia((prev) => {
      const existing = prev[slot];
      if (existing?.url) URL.revokeObjectURL(existing.url);
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const handleResetAllMedia = () => {
    Object.values(customMedia).forEach((entry) => {
      if (entry?.url) URL.revokeObjectURL(entry.url);
    });
    setCustomMedia({});
  };

  const handleJumpTo3D = () => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;
    const top = heroEl.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, heroEl.offsetHeight - window.innerHeight);
    window.scrollTo({ top: top + scrollable * 0.88, behavior: 'smooth' });
  };

  // Resolved active media URLs (local override takes priority over bundled presentation defaults)
  const heroVideoUrl =
    customMedia.heroInstallationVideo?.url ?? BUNDLED_ASSETS.heroInstallationVideo;
  const panelFrontTextureUrl =
    customMedia.panelFrontTexture?.url ?? BUNDLED_ASSETS.himo9Front;
  const panelBackTextureUrl =
    customMedia.panelBackTexture?.url ?? BUNDLED_ASSETS.himo9Back;
  const groundVideoUrl = customMedia.groundPushInVideo?.url ?? null;
  const aerialVideoUrl =
    customMedia.aerialOverviewVideo?.url ?? BUNDLED_ASSETS.aerialOverviewVideo;
  const customCanopyModelUrl = customMedia.canopy3DModel?.url ?? null;
  const customCanopyModelName = customMedia.canopy3DModel?.fileName ?? null;

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      <Navbar
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
        onOpenMediaLoader={() => setMediaDrawerOpen(true)}
        customMediaCount={Object.keys(customMedia).length}
        onJumpTo3D={handleJumpTo3D}
      />

      <main>
        <ScrollHeroSection
          lang={lang}
          heroVideoUrl={heroVideoUrl}
          frontTextureUrl={panelFrontTextureUrl}
          backTextureUrl={panelBackTextureUrl}
          sectionRef={heroSectionRef}
        />

        <EngineeringDashboard lang={lang} />

        <ImpactSustainabilitySection lang={lang} />

        <ArchitecturalShowcase
          lang={lang}
          groundVideoUrl={groundVideoUrl}
          aerialVideoUrl={aerialVideoUrl}
          onOpenMediaLoader={() => setMediaDrawerOpen(true)}
        />

        <CanopyExplorer3D
          lang={lang}
          panelFrontTextureUrl={panelFrontTextureUrl}
          customModelUrl={customCanopyModelUrl}
          customModelName={customCanopyModelName}
          onOpenMediaLoader={() => setMediaDrawerOpen(true)}
        />
      </main>

      {/* Quiet Executive Footer */}
      <footer className="border-t border-white/10 bg-[#050810] py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <p className="text-xs font-medium text-slate-300">
            {COPY.footer.copyright[lang]}
          </p>
          <p className="text-xs font-mono-num text-slate-400">
            {COPY.footer.specSummary[lang]}
          </p>
        </div>
      </footer>

      <MediaLoaderDrawer
        open={mediaDrawerOpen}
        lang={lang}
        customMedia={customMedia}
        onUploadFile={handleUploadFile}
        onResetSlot={handleResetSlot}
        onResetAll={handleResetAllMedia}
        onClose={() => setMediaDrawerOpen(false)}
      />
    </div>
  );
}
