import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEnergyFlowState,
  computeHeroPhaseState,
  detectImageContentBounds,
  HERO_OVERLAY_FADE_END,
  lerpDamped,
  PHASE_1_END,
  PHASE_2_END,
  VIDEO_SCRUB_START,
} from './scrollPhases';
import {
  ENGINEERING_KPIS,
  PANEL_HOTSPOTS,
  PROJECT_NUMBERS,
} from '../config/projectConfig';

test('hero overlay and dark scrim fade out between 0% and 6% scroll with -24px lift', () => {
  const top = computeHeroPhaseState(0);
  assert.equal(top.phase, 1);
  assert.equal(top.heroTitleOpacity, 1);
  assert.equal(top.heroScrimOpacity, 1);
  assert.equal(top.heroTitleTranslateY, 0);
  assert.equal(top.heroTitleInteractive, true);
  assert.equal(top.videoProgress, 0);
  assert.equal(top.videoScale, 1);
  assert.equal(top.videoOpacity, 1);

  const midFade = computeHeroPhaseState(HERO_OVERLAY_FADE_END / 2);
  assert.ok(Math.abs(midFade.heroTitleOpacity - 0.5) < 1e-6);
  assert.ok(Math.abs(midFade.heroScrimOpacity - 0.5) < 1e-6);
  assert.ok(Math.abs(midFade.heroTitleTranslateY - -12) < 1e-6);

  const faded = computeHeroPhaseState(HERO_OVERLAY_FADE_END);
  assert.equal(faded.heroTitleOpacity, 0);
  assert.equal(faded.heroScrimOpacity, 0);
  assert.equal(faded.heroTitleTranslateY, -24);
  assert.equal(faded.heroTitleInteractive, false);
});

test('hero Phase 1 locks video at frame 0 until 2% and scrubs linearly across 2% to 45%', () => {
  const beforeScrub = computeHeroPhaseState(0.01);
  assert.equal(beforeScrub.videoProgress, 0);

  const atStart = computeHeroPhaseState(VIDEO_SCRUB_START);
  assert.equal(atStart.videoProgress, 0);

  const midpointProgress = (VIDEO_SCRUB_START + PHASE_1_END) / 2;
  const mid = computeHeroPhaseState(midpointProgress);
  assert.equal(mid.phase, 1);
  assert.ok(Math.abs(mid.videoProgress - 0.5) < 1e-6);
  assert.equal(mid.videoScale, 1);

  const atEnd = computeHeroPhaseState(PHASE_1_END);
  assert.equal(atEnd.videoProgress, 1);
});

test('hero Phase 2 (45% to 70%) scales video up to 1.25 and crossfades into dark studio', () => {
  const midTransition = computeHeroPhaseState((PHASE_1_END + PHASE_2_END) / 2);
  assert.equal(midTransition.phase, 2);
  assert.equal(midTransition.videoProgress, 1);
  assert.ok(midTransition.videoScale > 1.05 && midTransition.videoScale < 1.2);
  assert.ok(midTransition.videoOpacity < 1 && midTransition.videoOpacity > 0);
  assert.ok(midTransition.transitionOverlayOpacity > 0.5);

  const endTransition = computeHeroPhaseState(PHASE_2_END);
  assert.equal(endTransition.phase, 3);
  assert.ok(Math.abs(endTransition.videoScale - 1.25) < 1e-6);
  assert.equal(endTransition.videoOpacity, 0);
  assert.equal(endTransition.is3DInteractive, true);
});

test('hero Phase 3 (70% to 100%) fully reveals interactive 3D studio', () => {
  const end = computeHeroPhaseState(1);
  assert.equal(end.phase, 3);
  assert.equal(end.studioProgress, 1);
  assert.equal(end.studioOpacity, 1);
  assert.equal(end.is3DInteractive, true);
});

test('exponential damping converges smoothly toward target without overshoot', () => {
  let v = 0;
  for (let i = 0; i < 60; i++) {
    v = lerpDamped(v, 1, 10, 1 / 60);
    assert.ok(v >= 0 && v <= 1);
  }
  assert.ok(v > 0.99);
});

test('hybrid energy flow enforces zero EV chargers and zero terminal grid tie-in in all modes', () => {
  const day = computeEnergyFlowState('day');
  assert.equal(day.bessDirection, 'charging');
  assert.ok(day.solarGenerationMW > 0);
  assert.equal(day.canopyLedLoadMW, 0);
  assert.equal(day.evChargersMW, 0);
  assert.equal(day.terminalGridTieMW, 0);

  const dusk = computeEnergyFlowState('dusk');
  assert.equal(dusk.canopyLit, true);
  assert.equal(dusk.bessDirection, 'charging');
  assert.equal(dusk.evChargersMW, 0);
  assert.equal(dusk.terminalGridTieMW, 0);

  const night = computeEnergyFlowState('night');
  assert.equal(night.solarGenerationMW, 0);
  assert.equal(night.bessDirection, 'discharging');
  assert.ok(night.canopyLedLoadMW > 0);
  assert.equal(night.evChargersMW, 0);
  assert.equal(night.terminalGridTieMW, 0);
});

test('exact engineering project KPIs and 4 panel hotspots match specification', () => {
  assert.equal(PROJECT_NUMBERS.totalPanels, 3810);
  assert.equal(PROJECT_NUMBERS.systemCapacityMWh, 2.8);
  assert.equal(PROJECT_NUMBERS.inverterMWh, 2);
  assert.equal(PROJECT_NUMBERS.bessMWh, 8);
  assert.equal(PROJECT_NUMBERS.panelLengthM, 2.278);
  assert.equal(PROJECT_NUMBERS.panelWidthM, 1.134);
  assert.equal(PROJECT_NUMBERS.panelThicknessM, 0.035);
  assert.equal(ENGINEERING_KPIS.length, 4);
  assert.equal(PANEL_HOTSPOTS.length, 4);
});

test('detectImageContentBounds trims white studio margins cleanly', () => {
  // 4x4 image where only the center 2x2 pixels are dark solar cells and outer ring is white
  const rgba = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const idx = (y * 4 + x) * 4;
      const isDark = x >= 1 && x <= 2 && y >= 1 && y <= 2;
      rgba[idx] = isDark ? 20 : 255;
      rgba[idx + 1] = isDark ? 25 : 255;
      rgba[idx + 2] = isDark ? 35 : 255;
      rgba[idx + 3] = 255;
    }
  }
  const bounds = detectImageContentBounds(rgba, 4, 4);
  assert.deepEqual(bounds, { x: 1, y: 1, width: 2, height: 2 });
});

test('isSoftwareOrDisabledRenderer safely flags Disabled GL_RENDERER and software rasterizers', async () => {
  const { isSoftwareOrDisabledRenderer } = await import('./webglSupport');
  assert.deepEqual(isSoftwareOrDisabledRenderer('Disabled'), {
    disabled: true,
    software: true,
  });
  assert.deepEqual(isSoftwareOrDisabledRenderer('Google SwiftShader'), {
    disabled: false,
    software: true,
  });
  assert.deepEqual(isSoftwareOrDisabledRenderer('ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)'), {
    disabled: false,
    software: false,
  });
});

