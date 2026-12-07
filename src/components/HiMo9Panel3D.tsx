import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';
import {
  COPY,
  Language,
  PANEL_HOTSPOTS,
  PanelHotspotConfig,
  PROJECT_NUMBERS,
} from '../config/projectConfig';
import { detectImageContentBounds } from '../utils/scrollPhases';
import { acquireWebGLContext } from '../utils/webglSupport';
import { Css3DRotation, HiMo9PanelCss3D } from './HiMo9PanelCss3D';

interface HiMo9Panel3DProps {
  lang: Language;
  frontTextureUrl: string;
  backTextureUrl: string;
  isActive: boolean;
}

const DEFAULT_CAMERA_POS: [number, number, number] = [2.15, 0.52, 4.35];
const DEFAULT_CAMERA_TARGET: [number, number, number] = [0, -0.18, 0];

const DEFAULT_CSS3D_ROTATION: Css3DRotation = { rotX: 6, rotY: -22 };

const HOTSPOT_CSS3D_ROTATIONS: Record<PanelHotspotConfig['id'], Css3DRotation> = {
  'front-cells': { rotX: 6, rotY: -10 },
  'rear-bifacial': { rotX: 4, rotY: 165 },
  'aluminum-frame': { rotX: 12, rotY: -36 },
  'hybrid-routing': { rotX: -6, rotY: 205 },
};

// Pre-allocated scratch vectors for zero-GC render loop
const _projVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

/**
 * Generates a procedural brushed anodized aluminum bump/roughness CanvasTexture.
 */
function createBrushedAluminumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const shade = 112 + Math.floor(Math.sin(y * 1.9) * 14 + ((y * 37) % 23));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  return tex;
}

/**
 * Generates a subtle procedural photovoltaic monocrystalline cell texture as immediate fallback
 * before external/local image loads (or if a custom file fails).
 */
function createProceduralSolarFallbackTexture(side: 'front' | 'back'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = side === 'front' ? '#10151f' : '#182130';
    ctx.fillRect(0, 0, 512, 1024);

    const cols = 6;
    const rows = 22;
    const pad = 10;
    const cellW = (512 - pad * 2) / cols;
    const cellH = (1024 - pad * 2 - 14) / rows;

    for (let r = 0; r < rows; r++) {
      const midGap = r >= rows / 2 ? 14 : 0;
      for (let c = 0; c < cols; c++) {
        const x = pad + c * cellW + 1.5;
        const y = pad + r * cellH + midGap + 1.5;
        ctx.fillStyle = side === 'front' ? '#141a26' : '#1e293b';
        ctx.fillRect(x, y, cellW - 3, cellH - 3);
      }
    }

    // Center busbar divider
    ctx.fillStyle = side === 'front' ? '#94a3b8' : '#cbd5e1';
    ctx.fillRect(pad, 512 - 5, 512 - pad * 2, 10);

    // Subtle cell grid hairlines
    ctx.strokeStyle = side === 'front' ? 'rgba(203,213,225,0.28)' : 'rgba(226,232,240,0.45)';
    ctx.lineWidth = 1.2;
    for (let c = 1; c < cols; c++) {
      const gx = pad + c * cellW;
      ctx.beginPath();
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, 1024 - pad);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const midGap = r >= rows / 2 ? 14 : 0;
      const gy = pad + r * cellH + midGap;
      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(512 - pad, gy);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft radial contact shadow disc texture.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Loads an image URL and auto-crops white/transparent product photo padding so the panel cells
 * fit flush inside our 3D extruded brushed aluminum frame without white edges.
 */
function loadCroppedPanelTexture(
  url: string,
  maxAnisotropy: number,
  insetRatio: number
): Promise<THREE.CanvasTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const probeCanvas = document.createElement('canvas');
      const probeMax = 512;
      const scale = Math.min(1, probeMax / Math.max(img.naturalWidth, img.naturalHeight));
      probeCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      probeCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const pCtx = probeCanvas.getContext('2d');
      if (!pCtx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      pCtx.drawImage(img, 0, 0, probeCanvas.width, probeCanvas.height);
      const imageData = pCtx.getImageData(0, 0, probeCanvas.width, probeCanvas.height);
      const bounds = detectImageContentBounds(
        imageData.data,
        probeCanvas.width,
        probeCanvas.height,
        242,
        16
      );

      // Map bounds back to full image coordinates and inset slightly to sit inside the 3D frame
      const rawX = (bounds.x / probeCanvas.width) * img.naturalWidth;
      const rawY = (bounds.y / probeCanvas.height) * img.naturalHeight;
      const rawW = (bounds.width / probeCanvas.width) * img.naturalWidth;
      const rawH = (bounds.height / probeCanvas.height) * img.naturalHeight;

      const insetX = rawW * insetRatio;
      const insetY = rawH * insetRatio * 0.55;

      const sx = Math.min(img.naturalWidth - 1, Math.max(0, rawX + insetX));
      const sy = Math.min(img.naturalHeight - 1, Math.max(0, rawY + insetY));
      const sw = Math.max(1, rawW - insetX * 2);
      const sh = Math.max(1, rawH - insetY * 2);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = 1024;
      outCanvas.height = 2048;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        reject(new Error('Output canvas unavailable'));
        return;
      }
      outCtx.drawImage(img, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

      const texture = new THREE.CanvasTexture(outCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = maxAnisotropy;
      texture.needsUpdate = true;
      resolve(texture);
    };
    img.onerror = () => reject(new Error(`Failed to load panel texture: ${url}`));
    img.src = url;
  });
}

export function HiMo9Panel3D({
  lang,
  frontTextureUrl,
  backTextureUrl,
  isActive,
}: HiMo9Panel3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hotspotElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const [activeHotspotId, setActiveHotspotId] = useState<PanelHotspotConfig['id'] | null>(
    'front-cells'
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [css3dTargetRot, setCss3dTargetRot] = useState<Css3DRotation>(DEFAULT_CSS3D_ROTATION);

  // Refs bridging React controls into the stable WebGL lifecycle without remounting
  const cameraGoalRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
    active: boolean;
  }>({
    pos: DEFAULT_CAMERA_POS,
    target: DEFAULT_CAMERA_TARGET,
    active: false,
  });
  const requestRenderRef = useRef<() => void>(() => {});
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const frontMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const backMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const maxAnisotropyRef = useRef<number>(4);

  const activeHotspot =
    PANEL_HOTSPOTS.find((h) => h.id === activeHotspotId) ?? null;

  const flyCameraTo = (
    pos: [number, number, number],
    target: [number, number, number],
    fallbackRot?: Css3DRotation
  ) => {
    if (fallbackRot) {
      setCss3dTargetRot({ ...fallbackRot });
    }
    cameraGoalRef.current = { pos, target, active: true };
    requestRenderRef.current();
  };

  const handleSelectHotspot = (hotspot: PanelHotspotConfig) => {
    setActiveHotspotId(hotspot.id);
    flyCameraTo(
      hotspot.cameraPosition,
      hotspot.cameraTarget,
      HOTSPOT_CSS3D_ROTATIONS[hotspot.id]
    );
  };

  const handleResetView = () => {
    setActiveHotspotId(null);
    flyCameraTo(DEFAULT_CAMERA_POS, DEFAULT_CAMERA_TARGET, DEFAULT_CSS3D_ROTATION);
  };

  // Mount Three.js WebGLRenderer once — strictly after verifying WebGL context availability
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    const probe = acquireWebGLContext(canvas);
    if (!probe.supported || !probe.context) {
      setWebglUnavailable(true);
      return;
    }

    const isSoftwareGl = probe.isSoftwareGl;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: probe.context,
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initialWidth = Math.max(container.clientWidth, 320);
    const initialHeight = Math.max(container.clientHeight, 320);
    renderer.setSize(initialWidth, initialHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    maxAnisotropyRef.current = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070B14');
    scene.fog = new THREE.FogExp2('#070B14', 0.09);

    // Mandatory studio environment map for realistic aluminum & glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, initialWidth / initialHeight, 0.1, 40);
    camera.position.set(...DEFAULT_CAMERA_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 6.8;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.45;
    controls.target.set(...DEFAULT_CAMERA_TARGET);
    controls.update();

    // Cancel any scripted camera transition immediately when the user drags
    const onControlStart = () => {
      cameraGoalRef.current.active = false;
      controls.autoRotate = false;
    };
    controls.addEventListener('start', onControlStart);

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#1e293b', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff3db', 1.85);
    keyLight.position.set(3.4, 4.2, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimCyan = new THREE.DirectionalLight('#38bdf8', 1.1);
    rimCyan.position.set(-3.2, 1.5, -3.4);
    scene.add(rimCyan);

    const backGold = new THREE.DirectionalLight('#fbbf24', 0.8);
    backGold.position.set(2.4, -1.8, -3.0);
    scene.add(backGold);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight('#f8fafc', 2.4, 2.4, 1.2);
      topSoftbox.position.set(0.6, 2.8, 1.9);
      topSoftbox.lookAt(0, 0, 0);
      scene.add(topSoftbox);

      const rearSoftbox = new THREE.RectAreaLight('#bae6fd', 1.8, 2.0, 1.2);
      rearSoftbox.position.set(-0.8, 1.0, -2.4);
      rearSoftbox.lookAt(0, 0, 0);
      scene.add(rearSoftbox);
    }

    // ---------------------------------------------------------
    // COMPOSITE MULTI-PART LONGi Hi-MO 9 PANEL GROUP
    // Exact 2.278m x 1.134m x 0.035m physical proportions
    // ---------------------------------------------------------
    const W = PROJECT_NUMBERS.panelWidthM; // 1.134
    const H = PROJECT_NUMBERS.panelLengthM; // 2.278
    const D = PROJECT_NUMBERS.panelThicknessM; // 0.035
    const frameBorder = 0.026;

    const panelGroup = new THREE.Group();
    // Lift panel cleanly into upper-center studio zone so bottom control dock never overlaps it
    panelGroup.position.y = 0.22;
    panelGroup.rotation.z = THREE.MathUtils.degToRad(-2);
    scene.add(panelGroup);

    const brushedTex = createBrushedAluminumTexture();
    const frameMaterial = new THREE.MeshPhysicalMaterial({
      color: '#9aa5b4',
      metalness: 0.88,
      roughness: 0.3,
      anisotropy: 0.75,
      bumpMap: brushedTex,
      bumpScale: 0.0015,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
    });

    const ral7016Material = new THREE.MeshStandardMaterial({
      color: '#343b44',
      metalness: 0.38,
      roughness: 0.68,
    });

    const junctionBoxMaterial = new THREE.MeshStandardMaterial({
      color: '#171c24',
      metalness: 0.15,
      roughness: 0.62,
    });

    const cableMaterial = new THREE.MeshStandardMaterial({
      color: '#0f131a',
      metalness: 0.1,
      roughness: 0.55,
    });

    const ledStripMaterial = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    });

    // 1. Four brushed anodized aluminum frame rails (top, bottom, left, right)
    const hRailGeo = new THREE.BoxGeometry(W, frameBorder, D);
    const topRail = new THREE.Mesh(hRailGeo, frameMaterial);
    topRail.position.set(0, H / 2 - frameBorder / 2, 0);
    topRail.castShadow = !isSoftwareGl;
    panelGroup.add(topRail);

    const bottomRail = new THREE.Mesh(hRailGeo, frameMaterial);
    bottomRail.position.set(0, -H / 2 + frameBorder / 2, 0);
    bottomRail.castShadow = !isSoftwareGl;
    panelGroup.add(bottomRail);

    const vRailGeo = new THREE.BoxGeometry(frameBorder, H - frameBorder * 2, D);
    const leftRail = new THREE.Mesh(vRailGeo, frameMaterial);
    leftRail.position.set(-W / 2 + frameBorder / 2, 0, 0);
    leftRail.castShadow = !isSoftwareGl;
    panelGroup.add(leftRail);

    const rightRail = new THREE.Mesh(vRailGeo, frameMaterial);
    rightRail.position.set(W / 2 - frameBorder / 2, 0, 0);
    rightRail.castShadow = !isSoftwareGl;
    panelGroup.add(rightRail);

    // 2. Inner bevel step lip around laminate perimeter
    const innerLipGeoH = new THREE.BoxGeometry(W - frameBorder * 1.4, 0.008, D * 0.72);
    const innerLipTop = new THREE.Mesh(innerLipGeoH, frameMaterial);
    innerLipTop.position.set(0, H / 2 - frameBorder - 0.003, 0.003);
    panelGroup.add(innerLipTop);

    const innerLipBottom = new THREE.Mesh(innerLipGeoH, frameMaterial);
    innerLipBottom.position.set(0, -H / 2 + frameBorder + 0.003, 0.003);
    panelGroup.add(innerLipBottom);

    // 3. Dark structural corner L-cleats (4 corners)
    const cornerGeo = new THREE.BoxGeometry(0.065, 0.065, D + 0.004);
    const cornerCoords: [number, number][] = [
      [-W / 2 + 0.032, H / 2 - 0.032],
      [W / 2 - 0.032, H / 2 - 0.032],
      [-W / 2 + 0.032, -H / 2 + 0.032],
      [W / 2 - 0.032, -H / 2 + 0.032],
    ];
    cornerCoords.forEach(([cx, cy]) => {
      const cleat = new THREE.Mesh(cornerGeo, ral7016Material);
      cleat.position.set(cx, cy, -0.004);
      panelGroup.add(cleat);
    });

    // 4. Front monocrystalline cell laminate + glossy glass surface
    const innerW = W - frameBorder * 2;
    const innerH = H - frameBorder * 2;
    const fallbackFrontTex = createProceduralSolarFallbackTexture('front');
    fallbackFrontTex.anisotropy = maxAnisotropyRef.current;

    const frontMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: fallbackFrontTex,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      envMapIntensity: 1.1,
    });
    frontMatRef.current = frontMaterial;

    const faceGeo = new THREE.PlaneGeometry(innerW, innerH);
    const frontMesh = new THREE.Mesh(faceGeo, frontMaterial);
    frontMesh.position.set(0, 0, D / 2 - 0.004);
    frontMesh.receiveShadow = !isSoftwareGl;
    panelGroup.add(frontMesh);

    // 5. Rear bifacial dual-glass cell surface
    const fallbackBackTex = createProceduralSolarFallbackTexture('back');
    fallbackBackTex.anisotropy = maxAnisotropyRef.current;

    const backMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: fallbackBackTex,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.95,
    });
    backMatRef.current = backMaterial;

    const backMesh = new THREE.Mesh(faceGeo, backMaterial);
    backMesh.rotation.y = Math.PI;
    backMesh.position.set(0, 0, -D / 2 + 0.004);
    panelGroup.add(backMesh);

    // 6. Core laminate backing plate between front and rear planes (eliminates light leaks)
    const coreGeo = new THREE.BoxGeometry(innerW, innerH, D - 0.012);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#0e1420',
      roughness: 0.8,
      metalness: 0.1,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    panelGroup.add(coreMesh);

    // 7. Three split IP68 rear junction boxes + curved MC4 solar cables (matching real Hi-MO 9 rear)
    const jBoxGeo = new THREE.BoxGeometry(0.085, 0.036, 0.022);
    const jBoxPositions = [-0.31, 0, 0.31];
    jBoxPositions.forEach((jx) => {
      const box = new THREE.Mesh(jBoxGeo, junctionBoxMaterial);
      box.position.set(jx, 0.01, -D / 2 - 0.008);
      panelGroup.add(box);
    });

    const leftCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, 0.01, -D / 2 - 0.012),
      new THREE.Vector3(-0.43, -0.02, -D / 2 - 0.02),
      new THREE.Vector3(-0.41, -0.08, -D / 2 - 0.018),
      new THREE.Vector3(-0.26, -0.08, -D / 2 - 0.015),
    ]);
    const leftCableGeo = new THREE.TubeGeometry(leftCableCurve, 20, 0.0055, 8, false);
    panelGroup.add(new THREE.Mesh(leftCableGeo, cableMaterial));

    const rightCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.35, 0.01, -D / 2 - 0.012),
      new THREE.Vector3(0.43, -0.02, -D / 2 - 0.02),
      new THREE.Vector3(0.41, -0.08, -D / 2 - 0.018),
      new THREE.Vector3(0.26, -0.08, -D / 2 - 0.015),
    ]);
    const rightCableGeo = new THREE.TubeGeometry(rightCableCurve, 20, 0.0055, 8, false);
    panelGroup.add(new THREE.Mesh(rightCableGeo, cableMaterial));

    // MC4 connector cylinders
    const mc4Geo = new THREE.CylinderGeometry(0.011, 0.011, 0.06, 12);
    mc4Geo.rotateZ(Math.PI / 2);
    const mc4Left = new THREE.Mesh(mc4Geo, junctionBoxMaterial);
    mc4Left.position.set(-0.24, -0.08, -D / 2 - 0.015);
    panelGroup.add(mc4Left);

    const mc4Right = new THREE.Mesh(mc4Geo, junctionBoxMaterial);
    mc4Right.position.set(0.24, -0.08, -D / 2 - 0.015);
    panelGroup.add(mc4Right);

    // 8. Rear structural mounting purlin rails (RAL 7016) + integrated 3500K canopy LED bar
    const purlinGeo = new THREE.BoxGeometry(W + 0.06, 0.042, 0.045);
    const upperPurlin = new THREE.Mesh(purlinGeo, ral7016Material);
    upperPurlin.position.set(0, 0.62, -D / 2 - 0.028);
    panelGroup.add(upperPurlin);

    const lowerPurlin = new THREE.Mesh(purlinGeo, ral7016Material);
    lowerPurlin.position.set(0, -0.62, -D / 2 - 0.028);
    panelGroup.add(lowerPurlin);

    // Warm 3500K linear LED luminaire housed cleanly along lower structural purlin
    const ledGeo = new THREE.BoxGeometry(W * 0.72, 0.018, 0.012);
    const ledMesh = new THREE.Mesh(ledGeo, ledStripMaterial);
    ledMesh.position.set(0, -0.648, -D / 2 - 0.036);
    panelGroup.add(ledMesh);

    // 9. Studio floor grid & soft radial contact shadow disc for grounded presentation
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.45, 32),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.08;
    scene.add(shadowPlane);

    const floorRingGeo = new THREE.RingGeometry(1.18, 1.2, 64);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -1.06;
    scene.add(floorRing);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Project 3D hotspot anchors into 2D DOM button positions without React re-renders
    const updateHotspotProjections = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      panelGroup.updateMatrixWorld();

      for (const h of PANEL_HOTSPOTS) {
        const el = hotspotElsRef.current[h.id];
        if (!el) continue;
        _projVec.set(h.anchor3D[0], h.anchor3D[1], h.anchor3D[2]);
        _projVec.applyMatrix4(panelGroup.matrixWorld);
        _projVec.project(camera);

        const isVisible = _projVec.z < 1 && _projVec.z > -1;
        const x = (_projVec.x * 0.5 + 0.5) * width;
        const y = (-_projVec.y * 0.5 + 0.5) * height;

        // Safe-zone clamping so projected markers never overlap top title badge or bottom control dock
        const safeTop = height > 700 ? 156 : 112;
        const safeBottom = height > 700 ? height - 245 : height - 180;
        const clampedX = Math.max(88, Math.min(width - 88, x));
        const clampedY = Math.max(safeTop, Math.min(safeBottom, y));

        el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -50%)`;
        el.style.opacity = isVisible ? '1' : '0';
      }
    };

    // Software-WebGL safe on-demand + smooth transition rendering scheduler
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;

      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        let needsFollowupFrame = false;

        // Smooth camera flight to selected hotspot or preset
        if (cameraGoalRef.current.active) {
          _targetPos.set(...cameraGoalRef.current.pos);
          _targetLook.set(...cameraGoalRef.current.target);

          if (isSoftwareGl) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            cameraGoalRef.current.active = false;
          } else {
            const alpha = 1 - Math.exp(-5.5 * Math.max(dt, 0.016));
            camera.position.lerp(_targetPos, alpha);
            controls.target.lerp(_targetLook, alpha);
            if (
              camera.position.distanceToSquared(_targetPos) < 0.0005 &&
              controls.target.distanceToSquared(_targetLook) < 0.0005
            ) {
              camera.position.copy(_targetPos);
              controls.target.copy(_targetLook);
              cameraGoalRef.current.active = false;
            } else {
              needsFollowupFrame = true;
            }
          }
        }

        const dampingChanged = controls.update();
        if (!isSoftwareGl && (dampingChanged || (controls.autoRotate && isActiveRef.current))) {
          needsFollowupFrame = true;
        }

        renderer.render(scene, camera);
        updateHotspotProjections();

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || needsFollowupFrame)) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Kick initial frame
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      brushedTex.dispose();
      fallbackFrontTex.dispose();
      fallbackBackTex.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Trigger render when Phase 3 activates
  useEffect(() => {
    if (isActive) {
      requestRenderRef.current();
    }
  }, [isActive]);

  // Dynamically load & crop front texture whenever URL updates (default or Media Loader)
  useEffect(() => {
    let cancelled = false;
    let createdTex: THREE.CanvasTexture | null = null;
    if (!frontTextureUrl) return;

    loadCroppedPanelTexture(frontTextureUrl, maxAnisotropyRef.current, 0.028)
      .then((tex) => {
        if (cancelled || !frontMatRef.current) {
          tex.dispose();
          return;
        }
        createdTex = tex;
        const prev = frontMatRef.current.map;
        frontMatRef.current.map = tex;
        frontMatRef.current.needsUpdate = true;
        if (prev && prev !== tex) prev.dispose();
        requestRenderRef.current();
      })
      .catch(() => {
        // Retain procedural solar fallback cleanly
      });

    return () => {
      cancelled = true;
      if (createdTex && frontMatRef.current?.map !== createdTex) {
        createdTex.dispose();
      }
    };
  }, [frontTextureUrl]);

  // Dynamically load & crop rear bifacial texture whenever URL updates
  useEffect(() => {
    let cancelled = false;
    let createdTex: THREE.CanvasTexture | null = null;
    if (!backTextureUrl) return;

    loadCroppedPanelTexture(backTextureUrl, maxAnisotropyRef.current, 0.028)
      .then((tex) => {
        if (cancelled || !backMatRef.current) {
          tex.dispose();
          return;
        }
        createdTex = tex;
        const prev = backMatRef.current.map;
        backMatRef.current.map = tex;
        backMatRef.current.needsUpdate = true;
        if (prev && prev !== tex) prev.dispose();
        requestRenderRef.current();
      })
      .catch(() => {
        // Retain procedural bifacial fallback cleanly
      });

    return () => {
      cancelled = true;
      if (createdTex && backMatRef.current?.map !== createdTex) {
        createdTex.dispose();
      }
    };
  }, [backTextureUrl]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#070B14] select-none"
      data-testid="himo9-3d-viewport"
      data-active-hotspot={activeHotspotId ?? 'none'}
    >
      {/* Isolated WebGL Mount Container (never mixes with React HUD siblings) */}
      <div
        ref={mountRef}
        data-testid="himo9-3d-canvas"
        className={`absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing ${
          webglUnavailable ? 'hidden' : ''
        }`}
      />

      {/* Interactive 360° CSS 3D Fallback when browser WebGL is disabled or sandboxed */}
      {webglUnavailable && (
        <HiMo9PanelCss3D
          lang={lang}
          frontTextureUrl={frontTextureUrl}
          backTextureUrl={backTextureUrl}
          activeHotspotId={activeHotspotId}
          targetRotation={css3dTargetRot}
          onSelectHotspot={handleSelectHotspot}
        />
      )}

      {/* Top-Left Minimal Studio Header (solid rgba, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-20 inset-x-0 z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="inline-flex flex-col gap-1 rounded-xl border border-white/10 bg-[#070B14]/85 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <span>{COPY.hero.phases.p3[lang]}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-mono-num text-slate-300">2.278 × 1.134 × 0.035 m</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
            {COPY.hero.studioHeading[lang]}
          </h2>
          <p className="text-xs text-slate-400">{COPY.hero.studioHint[lang]}</p>
        </div>
      </div>

      {/* 4 Interactive Projected Floating Hotspots for WebGL mode */}
      {!webglUnavailable && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {PANEL_HOTSPOTS.map((hotspot) => {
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
                ref={(el) => {
                  hotspotElsRef.current[hotspot.id] = el;
                }}
                type="button"
                onClick={() => handleSelectHotspot(hotspot)}
                aria-pressed={isSelected}
                className={`pointer-events-auto absolute top-0 left-0 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${accentBorder}`}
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
      )}

      {/* Collapsible Unified Bottom Control Dock + Active Hotspot Spec Readout */}
      <div className="pointer-events-none absolute bottom-5 inset-x-0 z-20 flex flex-col items-center px-4">
        {/* Active Hotspot Readout Card */}
        {activeHotspot && !dockCollapsed && (
          <div
            role="region"
            aria-live="polite"
            className="pointer-events-auto mb-2.5 w-full max-w-2xl rounded-xl border border-white/15 bg-[#0A101D]/92 px-5 py-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-mono-num font-semibold ${
                      activeHotspot.accent === 'gold' ? 'text-amber-400' : 'text-cyan-400'
                    }`}
                  >
                    {activeHotspot.index}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-medium text-slate-300">
                    {activeHotspot.metric[lang]}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-white">
                  {activeHotspot.title[lang]}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-300">
                  {activeHotspot.description[lang]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveHotspotId(null)}
                aria-label={lang === 'ar' ? 'إغلاق التفاصيل' : 'Dismiss specification'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Collapse / Expand Pill Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-expanded={!dockCollapsed}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#0A101D]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-amber-400" />
              <span>{COPY.hero.controls.showControls[lang]}</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
              <span>{COPY.hero.controls.hideControls[lang]}</span>
            </>
          )}
        </button>

        {/* Bottom Dock Bar */}
        {!dockCollapsed && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0A101D]/92 px-3 py-2 shadow-2xl max-w-4xl">
            {/* Hotspot Quick-Selectors */}
            <div className="flex flex-wrap items-center gap-1">
              {PANEL_HOTSPOTS.map((h) => {
                const selected = activeHotspotId === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectHotspot(h)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? h.accent === 'gold'
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="font-mono-num me-1.5 opacity-80">{h.index}</span>
                    <span>{h.title[lang]}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:block h-5 w-px bg-white/15 mx-1" aria-hidden="true" />

            {/* Camera Angle Presets */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => flyCameraTo([0, 0.25, 4.45], [0, -0.12, 0], { rotX: 4, rotY: 0 })}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {COPY.hero.controls.frontView[lang]}
              </button>
              <button
                type="button"
                onClick={() => flyCameraTo([0, 0.2, -4.45], [0, -0.12, 0], { rotX: 4, rotY: 180 })}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {COPY.hero.controls.rearView[lang]}
              </button>
              <button
                type="button"
                onClick={handleResetView}
                aria-label={COPY.hero.controls.reset[lang]}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{COPY.hero.controls.reset[lang]}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
