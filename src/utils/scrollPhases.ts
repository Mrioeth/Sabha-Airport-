export type HeroPhase = 1 | 2 | 3;

export interface HeroPhaseState {
  phase: HeroPhase;
  /** Raw clamped scroll progress across the 400vh hero container [0..1] */
  progress: number;
  /** Linearly mapped progress within 2% -> 45% used for video scrubbing [0..1] */
  videoProgress: number;
  /** Normalized progress within Phase 2 (45% -> 70%) used for zoom/crossfade [0..1] */
  transitionProgress: number;
  /** Normalized progress within Phase 3 (70% -> 100%) used for 3D reveal [0..1] */
  studioProgress: number;
  /** Video CSS scale: 1.0 in Phase 1, scales smoothly 1.0 -> 1.25 across Phase 2 */
  videoScale: number;
  /** Video opacity: 1.0 in Phase 1, fades smoothly 1.0 -> 0.0 across Phase 2 */
  videoOpacity: number;
  /** Phase 1 floating title overlay opacity: 1 -> 0 across 0% -> 6% scroll */
  heroTitleOpacity: number;
  /** Phase 1 dark contrast scrim opacity: 1 -> 0 across 0% -> 6% scroll */
  heroScrimOpacity: number;
  /** Phase 1 floating title vertical translation in px: 0 -> -24 across 0% -> 6% scroll */
  heroTitleTranslateY: number;
  /** Whether the hero title overlay should accept pointer events */
  heroTitleInteractive: boolean;
  /** Phase 2 transitional headline opacity */
  transitionOverlayOpacity: number;
  /** Phase 3 studio 3D canvas opacity [0..1] */
  studioOpacity: number;
  /** Whether the 3D scene should accept pointer interaction */
  is3DInteractive: boolean;
}

export const HERO_OVERLAY_FADE_END = 0.06;
export const VIDEO_SCRUB_START = 0.02;
export const PHASE_1_END = 0.45;
export const PHASE_2_END = 0.7;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes all visual and interactive states across the 400vh scroll-driven hero:
 * - 0%–6%: Hero title, spec strip, Scroll cue, and dark scrim fade out (opacity 1->0, translateY 0->-24px)
 * - Phase 1 (2%–45%): Linear video scrub installation (locked at frame 0 below 2%)
 * - Phase 2 (45%–70%): Scale-up (1.0 -> 1.25) and crossfade to dark studio
 * - Phase 3 (70%–100%): Interactive 3D LONGi Hi-MO 9 panel studio
 */
export function computeHeroPhaseState(rawProgress: number): HeroPhaseState {
  const progress = clamp01(rawProgress);

  // Linearly map 2% -> 45% scroll progress to 0 -> 1 video playback position
  const videoProgress = clamp01(
    (progress - VIDEO_SCRUB_START) / (PHASE_1_END - VIDEO_SCRUB_START)
  );
  const transitionProgress = clamp01((progress - PHASE_1_END) / (PHASE_2_END - PHASE_1_END));
  const studioProgress = clamp01((progress - PHASE_2_END) / (1 - PHASE_2_END));

  let phase: HeroPhase = 1;
  if (progress >= PHASE_2_END) {
    phase = 3;
  } else if (progress >= PHASE_1_END) {
    phase = 2;
  }

  const easedTransition = smoothstep(0, 1, transitionProgress);
  const videoScale = 1 + easedTransition * 0.25;
  const videoOpacity = 1 - smoothstep(0.12, 0.95, transitionProgress);

  // Immediately fade hero text + dark contrast scrim across 0% -> 6% scroll
  const overlayFade = smoothstep(0, HERO_OVERLAY_FADE_END, progress);
  const heroTitleOpacity = 1 - overlayFade;
  const heroScrimOpacity = 1 - overlayFade;
  const heroTitleTranslateY = overlayFade === 0 ? 0 : -24 * overlayFade;
  const heroTitleInteractive = heroTitleOpacity > 0.02;

  // Bell curve for Phase 2 transition copy (peaks around 57% scroll)
  const transitionIn = smoothstep(0.45, 0.54, progress);
  const transitionOut = 1 - smoothstep(0.62, 0.71, progress);
  const transitionOverlayOpacity = Math.min(transitionIn, transitionOut);

  // Studio 3D scene fades in smoothly as Phase 2 finishes into Phase 3
  const studioOpacity = smoothstep(0.6, 0.76, progress);
  const is3DInteractive = progress >= 0.66;

  return {
    phase,
    progress,
    videoProgress,
    transitionProgress,
    studioProgress,
    videoScale,
    videoOpacity,
    heroTitleOpacity,
    heroScrimOpacity,
    heroTitleTranslateY,
    heroTitleInteractive,
    transitionOverlayOpacity,
    studioOpacity,
    is3DInteractive,
  };
}

/**
 * Frame-rate independent exponential smoothing for silky video scrubbing and camera transitions.
 */
export function lerpDamped(
  current: number,
  target: number,
  lambda: number,
  dtSeconds: number
): number {
  const safeDt = Math.max(0, Math.min(dtSeconds, 0.1));
  const factor = 1 - Math.exp(-lambda * safeDt);
  return current + (target - current) * factor;
}

export type EnergyMode = 'day' | 'dusk' | 'night';

export interface EnergyFlowTelemetry {
  mode: EnergyMode;
  solarGenerationMW: number;
  inverterThroughputMW: number;
  canopyLedLoadMW: number;
  bessFlowMW: number; // positive = charging, negative = discharging
  bessDirection: 'charging' | 'discharging' | 'standby';
  evChargersMW: 0;
  terminalGridTieMW: 0;
  canopyLit: boolean;
}

/**
 * Deterministic hybrid energy flow telemetry for the interactive SVG diagram.
 * Enforces strict project boundaries: zero EV chargers and zero terminal grid tie-in.
 */
export function computeEnergyFlowState(mode: EnergyMode): EnergyFlowTelemetry {
  switch (mode) {
    case 'day':
      return {
        mode,
        solarGenerationMW: 2.0,
        inverterThroughputMW: 1.92,
        canopyLedLoadMW: 0.0,
        bessFlowMW: 1.92,
        bessDirection: 'charging',
        evChargersMW: 0,
        terminalGridTieMW: 0,
        canopyLit: false,
      };
    case 'dusk':
      return {
        mode,
        solarGenerationMW: 0.65,
        inverterThroughputMW: 0.62,
        canopyLedLoadMW: 0.18,
        bessFlowMW: 0.44,
        bessDirection: 'charging',
        evChargersMW: 0,
        terminalGridTieMW: 0,
        canopyLit: true,
      };
    case 'night':
      return {
        mode,
        solarGenerationMW: 0.0,
        inverterThroughputMW: 0.22,
        canopyLedLoadMW: 0.22,
        bessFlowMW: -0.22,
        bessDirection: 'discharging',
        evChargersMW: 0,
        terminalGridTieMW: 0,
        canopyLit: true,
      };
  }
}

export interface CropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Scans RGBA pixel buffer to find the tight non-white / non-transparent content bounding box.
 * Useful for automatically removing white studio margins from product PNGs before UV mapping.
 */
export function detectImageContentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  whiteThreshold = 244,
  alphaThreshold = 16
): CropBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const a = rgba[idx + 3];

      const isTransparent = a < alphaThreshold;
      const isNearWhite = r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold;

      if (!isTransparent && !isNearWhite) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}
