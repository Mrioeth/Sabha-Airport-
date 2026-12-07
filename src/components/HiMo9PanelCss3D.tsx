import { useEffect, useRef, useState } from 'react';
import {
  Language,
  PANEL_HOTSPOTS,
  PanelHotspotConfig,
} from '../config/projectConfig';

export interface Css3DRotation {
  rotX: number;
  rotY: number;
}

interface HiMo9PanelCss3DProps {
  lang: Language;
  frontTextureUrl: string;
  backTextureUrl: string;
  activeHotspotId: PanelHotspotConfig['id'] | null;
  targetRotation: Css3DRotation;
  onSelectHotspot: (hotspot: PanelHotspotConfig) => void;
}

const HOTSPOT_FALLBACK_POSITIONS: Record<
  PanelHotspotConfig['id'],
  { top: string; left: string }
> = {
  'front-cells': { top: '34%', left: '58%' },
  'rear-bifacial': { top: '52%', left: '41%' },
  'aluminum-frame': { top: '23%', left: '37%' },
  'hybrid-routing': { top: '60%', left: '60%' },
};

/**
 * Interactive 360° CSS 3D hardware-free fallback renderer for the LONGi Hi-MO 9 bifacial panel.
 * Activates automatically with zero WebGL console errors when a browser disables or sandboxes WebGL.
 */
export function HiMo9PanelCss3D({
  lang,
  frontTextureUrl,
  backTextureUrl,
  activeHotspotId,
  targetRotation,
  onSelectHotspot,
}: HiMo9PanelCss3DProps) {
  const [rot, setRot] = useState<Css3DRotation>(targetRotation);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; rotX: number; rotY: number } | null>(null);

  useEffect(() => {
    setRot(targetRotation);
  }, [targetRotation]);

  return (
    <div
      data-testid="himo9-css3d-fallback"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        setIsDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        dragStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          rotX: rot.rotX,
          rotY: rot.rotY,
        };
      }}
      onPointerMove={(e) => {
        if (!dragStartRef.current) return;
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;
        setRot({
          rotY: dragStartRef.current.rotY + dx * 0.45,
          rotX: Math.max(-42, Math.min(42, dragStartRef.current.rotX - dy * 0.35)),
        });
      }}
      onPointerUp={(e) => {
        setIsDragging(false);
        dragStartRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#070B14] cursor-grab active:cursor-grabbing select-none touch-none"
      style={{ perspective: '1400px' }}
    >
      {/* Subtle Studio Radial Glow & Floor Ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.1) 0%, rgba(245, 158, 11, 0.05) 32%, rgba(7, 11, 20, 0) 68%)',
        }}
      />

      {/* 3D Rotatable LONGi Hi-MO 9 Panel (exact 1.134 : 2.278 aspect ratio) */}
      <div
        className="relative -translate-y-12 sm:-translate-y-14"
        style={{
          width: 'min(265px, 46vw)',
          aspectRatio: '1134 / 2278',
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rot.rotX}deg) rotateY(${rot.rotY}deg)`,
          transition: isDragging ? 'none' : 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Front Face (Monocrystalline Cells + Brushed Anodized Aluminum Frame) */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[4px] border-[6px] border-[#9aa5b4] bg-[#0e1420] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          style={{
            transform: 'translateZ(6px)',
            backfaceVisibility: 'hidden',
          }}
        >
          <img
            src={frontTextureUrl}
            alt="LONGi Hi-MO 9 Front Monocrystalline Solar Cells"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-cover scale-[1.09]"
          />
          {/* Subtle Glass Specular Sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.02) 40%, rgba(56,189,248,0.06) 100%)',
            }}
          />
        </div>

        {/* Rear Face (Bifacial Glass + RAL 7016 Rails + 3500K LED Strip) */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[4px] border-[6px] border-[#9aa5b4] bg-[#141d2c] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          style={{
            transform: 'rotateY(180deg) translateZ(6px)',
            backfaceVisibility: 'hidden',
          }}
        >
          <img
            src={backTextureUrl}
            alt="LONGi Hi-MO 9 Rear Bifacial Glass"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-cover scale-[1.09]"
          />
          {/* Rear RAL 7016 Mounting Rails & 3500K Linear LED Bar */}
          <div className="pointer-events-none absolute inset-x-0 top-[20%] h-2.5 bg-[#343b44] shadow-md" />
          <div className="pointer-events-none absolute inset-x-0 bottom-[20%] h-2.5 bg-[#343b44] shadow-md" />
          <div className="pointer-events-none absolute inset-x-6 bottom-[18.2%] h-1 rounded-full bg-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.9)]" />
        </div>

        {/* Metallic Brushed Aluminum Thickness Edges (35mm Frame Depth) */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[12px] bg-gradient-to-b from-[#cbd5e1] via-[#94a3b8] to-[#cbd5e1]"
          style={{ transform: 'rotateY(-90deg) translateZ(6px)' }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-[12px] bg-gradient-to-b from-[#cbd5e1] via-[#94a3b8] to-[#cbd5e1]"
          style={{ transform: 'rotateY(90deg) translateZ(6px)' }}
        />
      </div>

      {/* 4 Interactive Hotspots Positioned Around the Panel */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {PANEL_HOTSPOTS.map((hotspot) => {
          const pos = HOTSPOT_FALLBACK_POSITIONS[hotspot.id];
          const isSelected = activeHotspotId === hotspot.id;
          const accentBorder =
            hotspot.accent === 'gold'
              ? isSelected
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-amber-400/45 bg-[#070B14]/88 text-slate-100 hover:border-amber-400'
              : isSelected
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-cyan-400/45 bg-[#070B14]/88 text-slate-100 hover:border-cyan-400';

          return (
            <button
              key={hotspot.id}
              type="button"
              onClick={() => onSelectHotspot(hotspot)}
              aria-pressed={isSelected}
              style={{ top: pos.top, left: pos.left }}
              className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${accentBorder}`}
            >
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  hotspot.accent === 'gold' ? 'text-amber-400' : 'text-cyan-400'
                }`}
              >
                {hotspot.index}
              </span>
              <span className="hidden sm:inline">{hotspot.title[lang]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
