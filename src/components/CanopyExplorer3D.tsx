import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Footprints,
  Layers,
  Moon,
  Mountain,
  Orbit,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import { COPY, Language } from '../config/projectConfig';
import {
  CANOPY_CAMERA_PRESETS,
  CANOPY_DIMS,
  CanopyBackdropMode,
  CanopyCameraPresetId,
  CanopyControlMode,
  CanopyLightingMode,
  WalkState,
  clampCameraHeight,
  clampWalkPitch,
  computeModelNormalization,
  computeYawPitchFromLook,
  stepWalkCamera,
} from '../utils/canopyExplorerMath';
import { CanopySceneBundle, buildCanopyScene } from '../utils/canopySceneBuilder';
import { acquireWebGLContext } from '../utils/webglSupport';

interface CanopyExplorer3DProps {
  lang: Language;
  panelFrontTextureUrl: string;
  customModelUrl: string | null;
  customModelName: string | null;
  onOpenMediaLoader: () => void;
}

interface CameraTransition {
  active: boolean;
  startTime: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  targetMode: CanopyControlMode;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m) as (keyof THREE.Material)[]) {
          const val = m[key];
          if (val instanceof THREE.Texture) {
            val.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

export function CanopyExplorer3D({
  lang,
  panelFrontTextureUrl,
  customModelUrl,
  customModelName,
  onOpenMediaLoader,
}: CanopyExplorer3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [activePreset, setActivePreset] = useState<CanopyCameraPresetId>('orbit');
  const [controlMode, setControlMode] = useState<CanopyControlMode>('orbit');
  const [lightingMode, setLightingMode] = useState<CanopyLightingMode>('day');
  const [backdropMode, setBackdropMode] = useState<CanopyBackdropMode>('desert');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelError, setModelError] = useState(false);

  // Mutable refs for the single-instance Three.js engine
  const controlModeRef = useRef<CanopyControlMode>(controlMode);
  controlModeRef.current = controlMode;

  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    bundle: CanopySceneBundle;
    isSoftwareGl: boolean;
    requestRender: () => void;
    transitionToPreset: (presetId: CanopyCameraPresetId) => void;
    setWalkKey: (dir: 'fwd' | 'back' | 'left' | 'right', active: boolean) => void;
  } | null>(null);

  // =========================================================================
  // 1. INITIALIZE THREE.JS WEBGL ENGINE ONCE ON MOUNT
  // =========================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full outline-none touch-none select-none';
    const probe = acquireWebGLContext(canvas);

    if (!probe.supported || !probe.context) {
      setWebglUnavailable(true);
      return;
    }

    container.appendChild(canvas);

    const isSoftwareGl = probe.isSoftwareGl;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: probe.context,
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const scene = new THREE.Scene();

    // Soft architectural PMREM reflections (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 260);
    const initialPreset = CANOPY_CAMERA_PRESETS.orbit;
    camera.position.set(...initialPreset.position);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 54;
    controls.minPolarAngle = 0.06;
    // Allow low under-canopy angles looking UP at purlins and solar panel undersides
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.update();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const bundle = buildCanopyScene(scene, isSoftwareGl, maxAnisotropy);
    bundle.applyEnvironment('day', 'desert');

    // Scratch state & walk-through physics
    const walkState: WalkState = {
      x: CANOPY_CAMERA_PRESETS.walk.position[0],
      y: CANOPY_CAMERA_PRESETS.walk.position[1],
      z: CANOPY_CAMERA_PRESETS.walk.position[2],
      ...computeYawPitchFromLook(
        CANOPY_CAMERA_PRESETS.walk.position,
        CANOPY_CAMERA_PRESETS.walk.target
      ),
    };

    const walkKeys = {
      fwd: false,
      back: false,
      left: false,
      right: false,
    };

    const transition: CameraTransition = {
      active: false,
      startTime: 0,
      durationMs: 650,
      fromPos: new THREE.Vector3(),
      toPos: new THREE.Vector3(),
      fromTarget: new THREE.Vector3(),
      toTarget: new THREE.Vector3(),
      targetMode: 'orbit',
    };

    const scratchLookDir = new THREE.Vector3();
    const scratchTarget = new THREE.Vector3();
    const walkEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    // Software-GL GPU fence helper so SwiftShader/llvmpipe never queues back-to-back frames
    let disposed = false;
    let rafId: number | null = null;
    let needsRender = true;
    let lastFrameTime = performance.now();
    let isPointerLooking = false;
    let activePointerId: number | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl) {
        cb();
        return;
      }
      const gl = renderer.getContext();
      if (gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.TIMEOUT_EXPIRED) {
              setTimeout(poll, 4);
              return;
            }
            gl.deleteSync(sync);
            cb();
          };
          setTimeout(poll, 0);
          return;
        }
      }
      setTimeout(cb, 16);
    };

    const hasWalkMovement = () =>
      controlModeRef.current === 'walk' &&
      (walkKeys.fwd || walkKeys.back || walkKeys.left || walkKeys.right);

    const scheduleFrame = () => {
      if (disposed || rafId !== null) return;
      rafId = requestAnimationFrame(tick);
    };

    const requestRender = () => {
      needsRender = true;
      scheduleFrame();
    };

    const applyWalkCameraTransform = () => {
      camera.position.set(walkState.x, walkState.y, walkState.z);
      walkEuler.set(walkState.pitch, walkState.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(walkEuler);
    };

    const tick = (now: number) => {
      rafId = null;
      if (disposed) return;

      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      let keepAnimating = false;

      // 1. Smooth camera preset transition
      if (transition.active) {
        const rawT = Math.min(1, (now - transition.startTime) / transition.durationMs);
        // Cubic ease-out
        const t = 1 - Math.pow(1 - rawT, 3);
        camera.position.lerpVectors(transition.fromPos, transition.toPos, t);
        camera.position.y = clampCameraHeight(camera.position.y);
        scratchTarget.lerpVectors(transition.fromTarget, transition.toTarget, t);

        if (transition.targetMode === 'orbit') {
          controls.target.copy(scratchTarget);
          controls.update();
        } else {
          camera.lookAt(scratchTarget);
        }

        needsRender = true;
        if (rawT < 1) {
          keepAnimating = true;
        } else {
          transition.active = false;
          if (transition.targetMode === 'walk') {
            walkState.x = camera.position.x;
            walkState.y = CANOPY_DIMS.walkEyeHeightM;
            walkState.z = camera.position.z;
            const yp = computeYawPitchFromLook(
              [camera.position.x, CANOPY_DIMS.walkEyeHeightM, camera.position.z],
              [scratchTarget.x, scratchTarget.y, scratchTarget.z]
            );
            walkState.yaw = yp.yaw;
            walkState.pitch = yp.pitch;
            applyWalkCameraTransform();
          }
        }
      } else if (controlModeRef.current === 'orbit') {
        const moved = controls.update();
        // Enforce asphalt floor clearance (y >= 0.4m) in Orbit & Pan mode
        if (camera.position.y < CANOPY_DIMS.minCameraYM) {
          camera.position.y = CANOPY_DIMS.minCameraYM;
        }
        if (controls.target.y < 0.25) {
          controls.target.y = 0.25;
        }
        if (moved) {
          needsRender = true;
          keepAnimating = true;
        }
      } else if (controlModeRef.current === 'walk') {
        const fwdInput = (walkKeys.fwd ? 1 : 0) - (walkKeys.back ? 1 : 0);
        const rightInput = (walkKeys.right ? 1 : 0) - (walkKeys.left ? 1 : 0);
        if (fwdInput !== 0 || rightInput !== 0) {
          const next = stepWalkCamera(walkState, {
            forward: fwdInput,
            right: rightInput,
            dtSec,
            speedMps: 5.5,
          });
          walkState.x = next.x;
          walkState.y = next.y;
          walkState.z = next.z;
          applyWalkCameraTransform();
          needsRender = true;
          keepAnimating = true;
        }
      }

      if (needsRender) {
        needsRender = false;
        renderer.render(scene, camera);
        afterDraw(() => {
          if (!disposed && (keepAnimating || needsRender || hasWalkMovement())) {
            scheduleFrame();
          }
        });
      } else if (keepAnimating || hasWalkMovement()) {
        scheduleFrame();
      }
    };

    const transitionToPreset = (presetId: CanopyCameraPresetId) => {
      const preset = CANOPY_CAMERA_PRESETS[presetId];
      transition.fromPos.copy(camera.position);
      transition.toPos.set(...preset.position);

      if (controlModeRef.current === 'orbit') {
        transition.fromTarget.copy(controls.target);
      } else {
        camera.getWorldDirection(scratchLookDir);
        transition.fromTarget.copy(camera.position).addScaledVector(scratchLookDir, 8);
      }
      transition.toTarget.set(...preset.target);
      transition.targetMode = preset.mode;
      transition.startTime = performance.now();
      transition.durationMs = isSoftwareGl ? 180 : 620;
      transition.active = true;

      controls.enabled = preset.mode === 'orbit';
      controlModeRef.current = preset.mode;
      setControlMode(preset.mode);
      setActivePreset(presetId);
      requestRender();
    };

    const setWalkKey = (dir: 'fwd' | 'back' | 'left' | 'right', active: boolean) => {
      walkKeys[dir] = active;
      if (active) {
        if (controlModeRef.current !== 'walk') {
          transitionToPreset('walk');
        }
        lastFrameTime = performance.now();
        requestRender();
      }
    };

    // OrbitControls change listener
    const handleControlsChange = () => {
      if (camera.position.y < CANOPY_DIMS.minCameraYM) {
        camera.position.y = CANOPY_DIMS.minCameraYM;
      }
      if (controls.target.y < 0.25) {
        controls.target.y = 0.25;
      }
      requestRender();
    };
    controls.addEventListener('change', handleControlsChange);

    // Pointer-drag look-around when in Walk-Through mode
    const onPointerDown = (e: PointerEvent) => {
      if (controlModeRef.current !== 'walk') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isPointerLooking = true;
      activePointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerLooking || e.pointerId !== activePointerId) return;
      if (controlModeRef.current !== 'walk') return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      const sensitivity = 0.0042;
      walkState.yaw -= dx * sensitivity;
      walkState.pitch = clampWalkPitch(walkState.pitch - dy * sensitivity);
      applyWalkCameraTransform();
      requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      isPointerLooking = false;
      activePointerId = null;
      canvas.releasePointerCapture?.(e.pointerId);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    // Keyboard WASD / Arrow navigation on window when Walk-Through mode is active
    const onKeyDown = (e: KeyboardEvent) => {
      if (controlModeRef.current !== 'walk') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      // Only capture walk keys while the 3D Explorer section is visible in viewport
      const rect = sectionRef.current?.getBoundingClientRect();
      if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) return;

      let handled = true;
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          walkKeys.fwd = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          walkKeys.back = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          walkKeys.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          walkKeys.right = true;
          break;
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
        lastFrameTime = performance.now();
        requestRender();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          walkKeys.fwd = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          walkKeys.back = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          walkKeys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          walkKeys.right = false;
          break;
      }
    };

    const onWindowBlur = () => {
      walkKeys.fwd = false;
      walkKeys.back = false;
      walkKeys.left = false;
      walkKeys.right = false;
      isPointerLooking = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    // WebGL context loss / restoration guards
    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const onContextRestored = () => {
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver keeps camera aspect & canvas resolution exact
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    engineRef.current = {
      scene,
      camera,
      renderer,
      controls,
      bundle,
      isSoftwareGl,
      requestRender,
      transitionToPreset,
      setWalkKey,
    };

    // Initial render
    requestRender();

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);

      disposeObjectTree(bundle.customModelMount);
      bundle.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
      engineRef.current = null;
    };
  }, []);

  // =========================================================================
  // 2. SYNC DAY/NIGHT LIGHTING & DESERT/STUDIO BACKDROP
  // =========================================================================
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.bundle.applyEnvironment(lightingMode, backdropMode);
    eng.requestRender();
  }, [lightingMode, backdropMode]);

  // =========================================================================
  // 3. SYNC LONGi Hi-MO 9 PANEL FRONT TEXTURE
  // =========================================================================
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !panelFrontTextureUrl) return;
    eng.bundle.setPanelFrontTexture(panelFrontTextureUrl, () => {
      eng.requestRender();
    });
  }, [panelFrontTextureUrl]);

  // =========================================================================
  // 4. DIRECT .GLB / .GLTF SKETCHUP MODEL OVERRIDE
  // =========================================================================
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    let cancelled = false;
    const { customModelMount, proceduralCanopyGroup } = eng.bundle;

    // Clear any prior loaded custom model
    disposeObjectTree(customModelMount);
    customModelMount.clear();
    setModelError(false);

    if (!customModelUrl) {
      proceduralCanopyGroup.visible = true;
      setModelLoading(false);
      eng.requestRender();
      return;
    }

    setModelLoading(true);
    const loader = new GLTFLoader();
    loader.load(
      customModelUrl,
      (gltf) => {
        if (cancelled) {
          disposeObjectTree(gltf.scene);
          return;
        }
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const norm = computeModelNormalization(size, center, box.min.y, 28);
        root.scale.setScalar(norm.scale);
        root.position.set(norm.offsetX, norm.offsetY, norm.offsetZ);

        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = !eng.isSoftwareGl;
            obj.receiveShadow = !eng.isSoftwareGl;
          }
        });

        customModelMount.add(root);
        proceduralCanopyGroup.visible = false;
        setModelLoading(false);
        eng.requestRender();
      },
      undefined,
      () => {
        if (cancelled) return;
        proceduralCanopyGroup.visible = true;
        setModelLoading(false);
        setModelError(true);
        eng.requestRender();
      }
    );

    return () => {
      cancelled = true;
    };
  }, [customModelUrl]);

  const handlePresetClick = useCallback((presetId: CanopyCameraPresetId) => {
    engineRef.current?.transitionToPreset(presetId);
  }, []);

  const handleWalkPad = useCallback(
    (dir: 'fwd' | 'back' | 'left' | 'right', active: boolean) => {
      engineRef.current?.setWalkKey(dir, active);
    },
    []
  );

  const presetButtons: {
    id: CanopyCameraPresetId;
    label: string;
    icon: typeof Orbit;
  }[] = [
    { id: 'orbit', label: COPY.explorer3d.presets.orbit[lang], icon: Orbit },
    { id: 'walk', label: COPY.explorer3d.presets.walk[lang], icon: Footprints },
    { id: 'side', label: COPY.explorer3d.presets.side[lang], icon: Eye },
    { id: 'top', label: COPY.explorer3d.presets.top[lang], icon: Layers },
  ];

  return (
    <section
      ref={sectionRef}
      id="canopy-3d-space"
      className="relative border-t border-white/10 bg-[#070B14] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
              {COPY.explorer3d.kicker[lang]}
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {COPY.explorer3d.title[lang]}
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-400">
              {COPY.explorer3d.subtitle[lang]}
            </p>
          </div>

          {/* Direct GLB Upload Trigger */}
          <div className="flex items-center gap-2.5 self-start lg:self-end shrink-0">
            <button
              type="button"
              onClick={onOpenMediaLoader}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                customModelUrl
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/60 hover:text-white'
              }`}
            >
              {customModelUrl ? (
                <Box className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span>
                {customModelUrl
                  ? `${COPY.explorer3d.toggles.customGlbActive[lang]}${customModelName ? ` · ${customModelName}` : ''}`
                  : COPY.explorer3d.toggles.loadGlb[lang]}
              </span>
            </button>
          </div>
        </div>

        {/* Real-Time 3D Interactive Stage */}
        <div className="relative mt-8 h-[68vh] min-h-[480px] max-h-[760px] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#050810] shadow-2xl">
          {webglUnavailable ? (
            /* Graceful Fallback when Hardware/Software WebGL is Disabled */
            <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#0B1222] to-[#050810]">
              <Compass className="h-10 w-10 text-amber-400" aria-hidden="true" />
              <h3 className="mt-4 font-display text-xl font-semibold text-white">
                {COPY.explorer3d.fallback.title[lang]}
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                {COPY.explorer3d.fallback.desc[lang]}
              </p>
              <p className="mt-6 text-xs font-mono-num text-amber-300/90">
                {COPY.explorer3d.fallback.specStrip[lang]}
              </p>
            </div>
          ) : (
            <>
              {/* Isolated Empty WebGL Mount Node */}
              <div ref={mountRef} className="absolute inset-0" />

              {/* Subtle Top-Start Mode Indicator & Model Status (no backdrop-blur over WebGL) */}
              {(modelLoading || modelError) && (
                <div className="pointer-events-none absolute top-4 start-4 z-20">
                  <div
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      modelError
                        ? 'border-rose-400/40 bg-[#1B0D14]/95 text-rose-200'
                        : 'border-amber-400/40 bg-[#070B14]/95 text-amber-200'
                    }`}
                  >
                    {modelError
                      ? COPY.explorer3d.modelStatus.error[lang]
                      : COPY.explorer3d.modelStatus.loading[lang]}
                  </div>
                </div>
              )}

              {/* Subtle Top-End Reset & Collapse HUD Toggle */}
              <div className="absolute top-4 end-4 z-20 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePresetClick('orbit')}
                  title={COPY.explorer3d.toggles.resetCamera[lang]}
                  aria-label={COPY.explorer3d.toggles.resetCamera[lang]}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14]/90 px-3 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">{COPY.explorer3d.toggles.resetCamera[lang]}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHudCollapsed((prev) => !prev)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14]/90 px-3 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-white transition-colors"
                >
                  {hudCollapsed ? (
                    <ChevronUp className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  )}
                  <span>
                    {hudCollapsed
                      ? COPY.explorer3d.toggles.showControls[lang]
                      : COPY.explorer3d.toggles.hideControls[lang]}
                  </span>
                </button>
              </div>

              {/* Touch / Presentation Walk D-Pad (Only shown in Walk-Through mode) */}
              {controlMode === 'walk' && !hudCollapsed && (
                <div
                  aria-label={COPY.explorer3d.presets.walk[lang]}
                  className="absolute bottom-28 end-4 z-20 grid grid-cols-3 gap-1.5 rounded-xl border border-white/15 bg-[#070B14]/92 p-2 shadow-xl"
                >
                  <div />
                  <button
                    type="button"
                    aria-label={COPY.explorer3d.dpad.forward[lang]}
                    onPointerDown={() => handleWalkPad('fwd', true)}
                    onPointerUp={() => handleWalkPad('fwd', false)}
                    onPointerLeave={() => handleWalkPad('fwd', false)}
                    onPointerCancel={() => handleWalkPad('fwd', false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white active:bg-amber-500 active:text-slate-950 transition-colors select-none"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label={COPY.explorer3d.dpad.left[lang]}
                    onPointerDown={() => handleWalkPad('left', true)}
                    onPointerUp={() => handleWalkPad('left', false)}
                    onPointerLeave={() => handleWalkPad('left', false)}
                    onPointerCancel={() => handleWalkPad('left', false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white active:bg-amber-500 active:text-slate-950 transition-colors select-none"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={COPY.explorer3d.dpad.backward[lang]}
                    onPointerDown={() => handleWalkPad('back', true)}
                    onPointerUp={() => handleWalkPad('back', false)}
                    onPointerLeave={() => handleWalkPad('back', false)}
                    onPointerCancel={() => handleWalkPad('back', false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white active:bg-amber-500 active:text-slate-950 transition-colors select-none"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={COPY.explorer3d.dpad.right[lang]}
                    onPointerDown={() => handleWalkPad('right', true)}
                    onPointerUp={() => handleWalkPad('right', false)}
                    onPointerLeave={() => handleWalkPad('right', false)}
                    onPointerCancel={() => handleWalkPad('right', false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white active:bg-amber-500 active:text-slate-950 transition-colors select-none"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Consolidated Collapsible Bottom Control Dock (Solid dark surface — zero backdrop-blur over WebGL) */}
              {!hudCollapsed && (
                <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center gap-2">
                  {/* Single-line Control Hint */}
                  <p className="rounded-md bg-[#070B14]/88 px-3 py-1 text-[11px] font-medium text-slate-300 border border-white/10 text-center">
                    {controlMode === 'walk'
                      ? COPY.explorer3d.hints.walk[lang]
                      : COPY.explorer3d.hints.orbit[lang]}
                  </p>

                  {/* Camera Presets + Day/Night LED + Studio/Desert Dock */}
                  <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#070B14]/94 p-1.5 shadow-2xl">
                    {/* 4 Camera Presets */}
                    {presetButtons.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = activePreset === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => handlePresetClick(btn.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-200 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{btn.label}</span>
                        </button>
                      );
                    })}

                    <div className="hidden sm:block h-5 w-px bg-white/15 mx-1" aria-hidden="true" />

                    {/* Day / Night 3500K LED Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        setLightingMode((prev) => (prev === 'day' ? 'night' : 'day'))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        lightingMode === 'night'
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                          : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                      }`}
                    >
                      {lightingMode === 'night' ? (
                        <Moon className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                      ) : (
                        <Sun className="h-3.5 w-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {lightingMode === 'night'
                          ? COPY.explorer3d.toggles.nightMode[lang]
                          : COPY.explorer3d.toggles.dayMode[lang]}
                      </span>
                    </button>

                    {/* Sebha Desert Horizon / Dark Studio Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        setBackdropMode((prev) => (prev === 'desert' ? 'studio' : 'desert'))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
                    >
                      <Mountain className="h-3.5 w-3.5 text-slate-300 shrink-0" aria-hidden="true" />
                      <span>
                        {backdropMode === 'desert'
                          ? COPY.explorer3d.toggles.desertHorizon[lang]
                          : COPY.explorer3d.toggles.studioBackdrop[lang]}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
