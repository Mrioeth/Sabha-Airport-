import * as THREE from 'three';
import {
  CANOPY_DIMS,
  CanopyBackdropMode,
  CanopyLightingMode,
  getWingHeightAtX,
} from './canopyExplorerMath';
import { detectImageContentBounds } from './scrollPhases';

export interface CanopySceneBundle {
  /** Group containing the procedural 4-column canopy + solar roof + LEDs (hidden when custom GLB is active). */
  proceduralCanopyGroup: THREE.Group;
  /** Group containing the asphalt lot, yellow bay lines, wheel stops, and parked cars. */
  parkingContextGroup: THREE.Group;
  /** Group where an optional user-uploaded .GLB/.GLTF model is mounted. */
  customModelMount: THREE.Group;
  /** Apply Day/Night lighting + Desert/Studio backdrop seamlessly. */
  applyEnvironment: (lighting: CanopyLightingMode, backdrop: CanopyBackdropMode) => void;
  /** Swap the LONGi Hi-MO 9 panel front texture dynamically when Media Loader changes. */
  setPanelFrontTexture: (url: string, onLoaded?: () => void) => void;
  /** Dispose all geometries, materials, textures, and lights cleanly. */
  dispose: () => void;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1f242c';
    ctx.fillRect(0, 0, size, size);

    // Deterministic subtle aggregate grain (no Math.random flicker across renders)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 14000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = Math.floor(24 + rand() * 30);
      const a = 0.2 + rand() * 0.35;
      ctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, ${a})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Very subtle tire-wear longitudinal variation
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.02)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.04)');
    grad.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 24);
  return tex;
}

function createSolarGridFallbackTexture(isBackside = false): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep monocrystalline navy-obsidian silicon gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    if (isBackside) {
      bg.addColorStop(0, '#182436');
      bg.addColorStop(0.5, '#1d2d44');
      bg.addColorStop(1, '#141e2e');
    } else {
      bg.addColorStop(0, '#0a162c');
      bg.addColorStop(0.5, '#102344');
      bg.addColorStop(1, '#081326');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Cell grid (6 cols x 12 half-cut rows)
    const cols = 6;
    const rows = 12;
    const cw = w / cols;
    const ch = h / rows;

    ctx.strokeStyle = isBackside ? 'rgba(148, 163, 184, 0.34)' : 'rgba(96, 165, 250, 0.24)';
    ctx.lineWidth = 2;
    for (let c = 1; c < cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * ch);
      ctx.lineTo(w, r * ch);
      ctx.stroke();
    }

    // Center split busbar divider
    ctx.fillStyle = isBackside ? 'rgba(203, 213, 225, 0.45)' : 'rgba(148, 163, 184, 0.32)';
    ctx.fillRect(0, h / 2 - 4, w, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.12,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(2, 4, 10, 0.72)');
    grad.addColorStop(0.65, 'rgba(2, 4, 10, 0.38)');
    grad.addColorStop(1, 'rgba(2, 4, 10, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Builds a single architectural symmetric curved Y-column (RAL 7016 steel I-beam)
 * with bolted base plate, circular web lightening holes, curved flanges,
 * and welded transverse stiffener plates.
 */
function buildCurvedYColumn(
  steelMat: THREE.MeshStandardMaterial,
  steelDarkMat: THREE.MeshStandardMaterial,
  concreteMat: THREE.MeshStandardMaterial,
  geometriesToTrack: THREE.BufferGeometry[],
  castShadows: boolean
): THREE.Group {
  const col = new THREE.Group();
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToTrack.push(g);
    return g;
  };

  const tiltRad = (CANOPY_DIMS.tiltDeg * Math.PI) / 180;
  const tanTilt = Math.tan(tiltRad);
  const valleyY = CANOPY_DIMS.valleyHeightM;
  const armEndX = 5.48;
  const armTopAt = (absX: number) => valleyY - 0.04 + absX * tanTilt;
  const armTipBotY = armTopAt(armEndX) - 0.19; // tapered V-rafter tip depth

  // 1. Low concrete plinth & bolted steel base plate with gussets and 8 anchor bolts
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.08, 0.92)), concreteMat);
  plinth.position.y = 0.04;
  plinth.receiveShadow = castShadows;
  col.add(plinth);

  const basePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.045, 0.76)), steelDarkMat);
  basePlate.position.y = 0.1025;
  basePlate.castShadow = castShadows;
  basePlate.receiveShadow = castShadows;
  col.add(basePlate);

  const boltGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.065, 6));
  const boltOffsets: [number, number][] = [
    [-0.29, -0.29],
    [0, -0.29],
    [0.29, -0.29],
    [-0.29, 0],
    [0.29, 0],
    [-0.29, 0.29],
    [0, 0.29],
    [0.29, 0.29],
  ];
  for (const [bx, bz] of boltOffsets) {
    const bolt = new THREE.Mesh(boltGeo, steelMat);
    bolt.position.set(bx, 0.145, bz);
    col.add(bolt);
  }

  // Base triangular gusset stiffeners
  const gussetGeo = track(new THREE.BoxGeometry(0.14, 0.24, 0.024));
  for (const sx of [-0.26, 0.26]) {
    for (const sz of [-0.14, 0.14]) {
      const g = new THREE.Mesh(gussetGeo, steelDarkMat);
      g.position.set(sx, 0.24, sz);
      col.add(g);
    }
  }

  // 2. Main Fabricated Steel I-Beam Web (Symmetric Curved Y-Profile + Tapered V-Rafters)
  const webShape = new THREE.Shape();
  webShape.moveTo(-0.23, 0.125);
  webShape.lineTo(0.23, 0.125);
  // Right vertical stem rising into smooth curved right Y-arm underside
  webShape.lineTo(0.23, 1.38);
  webShape.bezierCurveTo(0.26, 2.02, 1.18, 2.54, 2.75, 2.86);
  webShape.lineTo(armEndX, armTipBotY);
  // Right tapered rafter outer endcap
  webShape.lineTo(armEndX, armTopAt(armEndX));
  // Right upper V-rafter chord descending straight to central valley
  webShape.lineTo(0, valleyY - 0.04);
  // Left upper V-rafter chord ascending symmetrically to left eave
  webShape.lineTo(-armEndX, armTopAt(armEndX));
  // Left tapered rafter outer endcap
  webShape.lineTo(-armEndX, armTipBotY);
  // Left sweeping curved Y-arm underside returning smoothly to left vertical stem
  webShape.lineTo(-2.75, 2.86);
  webShape.bezierCurveTo(-1.18, 2.54, -0.26, 2.02, -0.23, 1.38);
  webShape.closePath();

  // Punch circular architectural web lightening holes along stem, curved Y-arms & V-rafters
  const webHoles: [number, number, number][] = [
    // Central vertical stem
    [0, 0.56, 0.095],
    [0, 1.04, 0.105],
    [0, 1.56, 0.115],
    [0, 2.18, 0.135],
    // Right curved Y-arm & tapered V-rafter
    [0.82, 2.48, 0.125],
    [1.58, 2.76, 0.118],
    [2.38, 2.98, 0.105],
    [3.22, 3.16, 0.088],
    [4.08, 3.31, 0.072],
    [4.84, 3.43, 0.056],
    // Mirror-symmetric left curved Y-arm & tapered V-rafter
    [-0.82, 2.48, 0.125],
    [-1.58, 2.76, 0.118],
    [-2.38, 2.98, 0.105],
    [-3.22, 3.16, 0.088],
    [-4.08, 3.31, 0.072],
    [-4.84, 3.43, 0.056],
  ];

  for (const [hx, hy, hr] of webHoles) {
    const hole = new THREE.Path();
    hole.absarc(hx, hy, hr, 0, Math.PI * 2, true);
    webShape.holes.push(hole);
  }

  const webDepth = 0.055;
  const webGeo = track(
    new THREE.ExtrudeGeometry(webShape, {
      depth: webDepth,
      bevelEnabled: false,
      curveSegments: 24,
    })
  );
  webGeo.translate(0, 0, -webDepth / 2);
  const webMesh = new THREE.Mesh(webGeo, steelMat);
  webMesh.castShadow = castShadows;
  webMesh.receiveShadow = castShadows;
  col.add(webMesh);

  // 3. I-Beam Outer Flanges (wide 0.30m steel plates welded along stem, curved arms, and top chords)
  const flangeWidthZ = 0.30;
  const flangeThick = 0.036;

  // Helper to build a segmented flange ribbon along a 2D curve of (x, y) points
  const addFlangeAlongPoints = (pts: THREE.Vector2[], offsetSign: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 1e-4) continue;
      const angle = Math.atan2(dy, dx);
      // Normal pointing outward from web edge
      const nx = (-dy / segLen) * offsetSign;
      const ny = (dx / segLen) * offsetSign;
      const segMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(segLen + 0.018, flangeThick, flangeWidthZ)),
        steelDarkMat
      );
      segMesh.position.set(
        (a.x + b.x) / 2 + nx * (flangeThick * 0.45),
        (a.y + b.y) / 2 + ny * (flangeThick * 0.45),
        0
      );
      segMesh.rotation.z = angle;
      segMesh.castShadow = castShadows;
      segMesh.receiveShadow = castShadows;
      col.add(segMesh);
    }
  };

  // Vertical stem left & right flanges
  for (const side of [-1, 1]) {
    const stemFlange = new THREE.Mesh(
      track(new THREE.BoxGeometry(flangeThick, 1.28, flangeWidthZ)),
      steelDarkMat
    );
    stemFlange.position.set(side * (0.23 + flangeThick * 0.45), 0.76, 0);
    stemFlange.castShadow = castShadows;
    stemFlange.receiveShadow = castShadows;
    col.add(stemFlange);
  }

  // Sweeping curved underside Y-arm flanges (left & right)
  for (const side of [-1, 1]) {
    const curve = new THREE.CubicBezierCurve(
      new THREE.Vector2(side * 0.23, 1.38),
      new THREE.Vector2(side * 0.26, 2.02),
      new THREE.Vector2(side * 1.18, 2.54),
      new THREE.Vector2(side * 2.75, 2.86)
    );
    const curvePts = curve.getPoints(12);
    curvePts.push(new THREE.Vector2(side * armEndX, armTipBotY));
    addFlangeAlongPoints(curvePts, side === 1 ? -1 : 1);

    // Top V-rafter chord flange (straight 8° slope)
    const topPts = [
      new THREE.Vector2(0, valleyY - 0.04),
      new THREE.Vector2(side * armEndX, armTopAt(armEndX)),
    ];
    addFlangeAlongPoints(topPts, side === 1 ? 1 : -1);
  }

  // 4. Welded Transverse Stiffener Plates along stem, curved arms & V-rafters
  const stemStiffGeo = track(new THREE.BoxGeometry(0.45, 0.022, flangeWidthZ - 0.03));
  for (const sy of [0.34, 0.80, 1.29, 1.85]) {
    const plate = new THREE.Mesh(stemStiffGeo, steelDarkMat);
    plate.position.set(0, sy, 0);
    col.add(plate);
  }

  const armStiffSpecs: [number, number, number, number][] = [
    // [absX, midY, height, tiltZ]
    [0.44, 2.30, 0.62, -0.35],
    [1.20, 2.64, 0.52, -0.22],
    [1.98, 2.89, 0.44, -0.14],
    [2.80, 3.07, 0.36, -0.14],
    [3.65, 3.24, 0.30, -0.14],
    [4.48, 3.38, 0.24, -0.14],
    [5.20, 3.50, 0.19, -0.14],
  ];
  for (const side of [-1, 1]) {
    for (const [ax, ay, ah, az] of armStiffSpecs) {
      const stiff = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.022, ah, flangeWidthZ - 0.035)),
        steelDarkMat
      );
      stiff.position.set(side * ax, ay, 0);
      stiff.rotation.z = side * az;
      col.add(stiff);
    }
  }

  // Subtle decorative circular collar rings around the main lightening holes for close-up crispness
  const ringGeo = track(new THREE.TorusGeometry(0.115, 0.011, 6, 18));
  for (const [hx, hy] of [
    [0, 1.56],
    [0, 2.18],
    [0.82, 2.48],
    [-0.82, 2.48],
    [1.58, 2.76],
    [-1.58, 2.76],
  ]) {
    for (const zOff of [-0.03, 0.03]) {
      const ring = new THREE.Mesh(ringGeo, steelDarkMat);
      ring.position.set(hx, hy, zOff);
      col.add(ring);
    }
  }

  return col;
}

/**
 * Builds a sleek sculpted low-poly modern sedan or SUV using a continuous
 * beveled side-profile extrusion grounded flush at y = 0.
 */
function buildVehicle(
  isSuv: boolean,
  bodyColorHex: number,
  contactShadowTex: THREE.Texture,
  geometriesToTrack: THREE.BufferGeometry[],
  materialsToTrack: THREE.Material[],
  castShadows: boolean
): THREE.Group {
  const car = new THREE.Group();
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToTrack.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToTrack.push(m);
    return m;
  };

  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: bodyColorHex,
      metalness: 0.44,
      roughness: 0.24,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.2,
      roughness: 0.1,
      clearcoat: 1.0,
    })
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.72, metalness: 0.2 })
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2ccd6, roughness: 0.26, metalness: 0.85 })
  );
  const headMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff3d1,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );
  const tailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    })
  );

  // Dimensions oriented along local +X (front) to -X (rear), width along Z
  const length = isSuv ? 4.65 : 4.58;
  const width = isSuv ? 1.88 : 1.80;
  const wheelRadius = isSuv ? 0.37 : 0.33;
  const baseY = isSuv ? 0.28 : 0.21;
  const beltY = isSuv ? 0.94 : 0.78;
  const roofY = isSuv ? 1.56 : 1.32;

  // Soft radial contact shadow disc resting just above asphalt
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  const shadowMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(length + 0.8, width + 0.7)),
    shadowMat
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  car.add(shadowMesh);

  // Continuous sculpted side-profile body (hood -> raked windshield -> roof -> hatch/trunk)
  const halfL = length / 2;
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-halfL + 0.08, baseY);
  bodyShape.lineTo(halfL - 0.08, baseY);
  // Front bumper & sloped hood
  bodyShape.lineTo(halfL, baseY + 0.14);
  bodyShape.lineTo(halfL - 0.06, beltY - 0.08);
  bodyShape.lineTo(isSuv ? 1.12 : 1.04, beltY);
  // Seamless raked windshield to front roof header
  bodyShape.lineTo(isSuv ? 0.52 : 0.34, roofY);
  // Sleek roofline to rear roof header
  bodyShape.lineTo(isSuv ? -1.48 : -0.96, roofY - 0.03);
  // Rear hatch (SUV) or fastback rear window (Sedan)
  if (isSuv) {
    bodyShape.lineTo(-halfL + 0.14, beltY + 0.04);
    bodyShape.lineTo(-halfL, baseY + 0.16);
  } else {
    bodyShape.lineTo(-1.72, beltY + 0.02);
    bodyShape.lineTo(-halfL + 0.04, beltY - 0.06);
    bodyShape.lineTo(-halfL, baseY + 0.16);
  }
  bodyShape.closePath();

  const bodyDepth = width - 0.12;
  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: bodyDepth,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    })
  );
  bodyGeo.translate(0, 0, -bodyDepth / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = castShadows;
  bodyMesh.receiveShadow = castShadows;
  car.add(bodyMesh);

  // Lower dark aerodynamic skirt sill
  const sill = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(length - 0.24, 0.11, width - 0.06)),
    trimMat
  );
  sill.position.y = baseY + 0.02;
  car.add(sill);

  // Flush sculpted dark tinted greenhouse glass insert (slightly wider on Z so windows read crisply)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(isSuv ? 1.04 : 0.96, beltY + 0.02);
  glassShape.lineTo(isSuv ? 0.50 : 0.33, roofY - 0.05);
  glassShape.lineTo(isSuv ? -1.44 : -0.94, roofY - 0.07);
  glassShape.lineTo(isSuv ? -halfL + 0.22 : -1.66, beltY + 0.04);
  glassShape.closePath();

  const glassDepth = width - 0.10;
  const glassGeo = trackGeo(
    new THREE.ExtrudeGeometry(glassShape, {
      depth: glassDepth,
      bevelEnabled: false,
    })
  );
  glassGeo.translate(0, 0, -glassDepth / 2);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  car.add(glassMesh);

  // Dark wheel-well backing arches so tires sit cleanly inside recessed pockets
  const archGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius + 0.06, wheelRadius + 0.06, width - 0.06, 16));
  archGeo.rotateX(Math.PI / 2);

  const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 18));
  tireGeo.rotateX(Math.PI / 2);
  const rimGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, 0.255, 12)
  );
  rimGeo.rotateX(Math.PI / 2);

  const wheelBaseHalf = length * 0.305;
  const trackHalf = width / 2 - 0.09;
  for (const wx of [-wheelBaseHalf, wheelBaseHalf]) {
    const arch = new THREE.Mesh(archGeo, trimMat);
    arch.position.set(wx, wheelRadius, 0);
    car.add(arch);

    for (const wz of [-trackHalf, trackHalf]) {
      const tire = new THREE.Mesh(tireGeo, trimMat);
      tire.position.set(wx, wheelRadius, wz);
      tire.castShadow = castShadows;
      car.add(tire);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, wheelRadius, wz);
      car.add(rim);
    }
  }

  // Sleek LED Headlight bar (+X front) & Taillight bar (-X rear)
  const frontLight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 0.09, width - 0.32)),
    headMat
  );
  frontLight.position.set(halfL + 0.02, beltY - 0.18, 0);
  car.add(frontLight);

  const rearLight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 0.085, width - 0.28)),
    tailMat
  );
  rearLight.position.set(-halfL - 0.02, beltY - 0.12, 0);
  car.add(rearLight);

  return car;
}

/**
 * Constructs the full procedural 4-column Sebha Airport Solar Carport scene,
 * parking lot context, Day/Night 3500K LED rig, and dynamic texture/environment API.
 */
export function buildCanopyScene(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): CanopySceneBundle {
  const geometriesToTrack: THREE.BufferGeometry[] = [];
  const materialsToTrack: THREE.Material[] = [];
  const texturesToTrack: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToTrack.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToTrack.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texturesToTrack.push(t);
    return t;
  };

  const castShadows = !isSoftwareGl;

  // Shared PBR Materials
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x383e42, // RAL 7016 Anthracite Grey
      metalness: 0.64,
      roughness: 0.44,
    })
  );
  const steelDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b3136,
      metalness: 0.70,
      roughness: 0.38,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c636c,
      metalness: 0.05,
      roughness: 0.88,
    })
  );
  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      metalness: 0.80,
      roughness: 0.28,
    })
  );

  const fallbackFrontTex = trackTex(createSolarGridFallbackTexture(false));
  fallbackFrontTex.anisotropy = Math.min(8, maxAnisotropy);
  const backTex = trackTex(createSolarGridFallbackTexture(true));
  backTex.anisotropy = Math.min(4, maxAnisotropy);

  const solarFrontMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: fallbackFrontTex,
      metalness: 0.16,
      roughness: 0.18,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
      reflectivity: 0.9,
    })
  );
  const solarBackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backTex,
      metalness: 0.22,
      roughness: 0.36,
    })
  );

  // 3500K Recessed Linear LED Material
  const ledStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff4df,
      emissive: 0xffd79b,
      emissiveIntensity: 0.15,
      roughness: 0.25,
      metalness: 0.05,
    })
  );

  // =========================================================================
  // 1. PROCEDURAL CANOPY GROUP (4 Y-Columns + Butterfly V-Roof + 3500K LEDs)
  // =========================================================================
  const proceduralCanopyGroup = new THREE.Group();
  proceduralCanopyGroup.name = 'SebhaProceduralCanopy';
  scene.add(proceduralCanopyGroup);

  // 4 Identical Symmetric Curved Y-Columns aligned on central Z axis
  const baseColumn = buildCurvedYColumn(
    steelMat,
    steelDarkMat,
    concreteMat,
    geometriesToTrack,
    castShadows
  );
  for (const colZ of CANOPY_DIMS.columnZPositions) {
    const colInstance = colZ === CANOPY_DIMS.columnZPositions[0] ? baseColumn : baseColumn.clone();
    colInstance.position.set(0, 0, colZ);
    proceduralCanopyGroup.add(colInstance);
  }

  // Central Valley Box Gutter Beam tying all 4 columns longitudinally
  const valleyBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.24, CANOPY_DIMS.roofLengthM)),
    steelDarkMat
  );
  valleyBeam.position.set(0, CANOPY_DIMS.valleyHeightM - 0.11, 0);
  valleyBeam.castShadow = castShadows;
  valleyBeam.receiveShadow = castShadows;
  proceduralCanopyGroup.add(valleyBeam);

  // Subtle central rainwater channel trim on top of valley beam
  const gutterLip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.06, CANOPY_DIMS.roofLengthM + 0.04)),
    steelMat
  );
  gutterLip.position.set(0, CANOPY_DIMS.valleyHeightM + 0.03, 0);
  proceduralCanopyGroup.add(gutterLip);

  // Longitudinal Underside Purlins & Fascia Edge Beams (visible looking up!)
  const tiltRad = (CANOPY_DIMS.tiltDeg * Math.PI) / 180;
  const purlinOffsetsX = [0.78, 1.72, 2.66, 3.60, 4.54, 5.42];
  const purlinGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.145, CANOPY_DIMS.roofLengthM));
  const eaveFasciaGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.22, CANOPY_DIMS.roofLengthM + 0.12));

  for (const side of [-1, 1]) {
    for (const px of purlinOffsetsX) {
      const purlin = new THREE.Mesh(purlinGeo, steelMat);
      const ySurf = getWingHeightAtX(px);
      purlin.position.set(side * px, ySurf + 0.055, 0);
      purlin.rotation.z = side * tiltRad;
      purlin.castShadow = castShadows;
      purlin.receiveShadow = castShadows;
      proceduralCanopyGroup.add(purlin);
    }

    // Outer perimeter architectural fascia edge trim
    const fascia = new THREE.Mesh(eaveFasciaGeo, steelDarkMat);
    const eaveX = CANOPY_DIMS.wingHalfSpanM;
    fascia.position.set(side * eaveX, getWingHeightAtX(eaveX) + 0.10, 0);
    fascia.rotation.z = side * tiltRad;
    fascia.castShadow = castShadows;
    proceduralCanopyGroup.add(fascia);
  }

  // LONGi Hi-MO 9 Solar Panel Grid (InstancedMesh: 2 wings x 2 slope rows x 25 cols = 100 panels)
  const panelsAlongZ = 25;
  const rowsPerWing = 2;
  const totalPanels = 2 * rowsPerWing * panelsAlongZ;

  const panelSpanSlope = 2.48; // along tilted wing X
  const panelWidthZ = 1.135; // along Z
  const panelGapZ = 0.045;
  const panelGapSlope = 0.07;

  const frameGeo = trackGeo(new THREE.BoxGeometry(panelSpanSlope, 0.042, panelWidthZ));
  const frontGlassGeo = trackGeo(
    new THREE.BoxGeometry(panelSpanSlope - 0.05, 0.012, panelWidthZ - 0.05)
  );
  const backGlassGeo = trackGeo(
    new THREE.BoxGeometry(panelSpanSlope - 0.06, 0.01, panelWidthZ - 0.06)
  );

  const frameInst = new THREE.InstancedMesh(frameGeo, frameMat, totalPanels);
  const frontInst = new THREE.InstancedMesh(frontGlassGeo, solarFrontMat, totalPanels);
  const backInst = new THREE.InstancedMesh(backGlassGeo, solarBackMat, totalPanels);
  frameInst.castShadow = castShadows;
  frameInst.receiveShadow = castShadows;
  frontInst.receiveShadow = castShadows;

  const dummy = new THREE.Object3D();
  let idx = 0;
  const totalZSpan = panelsAlongZ * panelWidthZ + (panelsAlongZ - 1) * panelGapZ;
  const zStart = -totalZSpan / 2 + panelWidthZ / 2;

  for (const side of [-1, 1]) {
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);
    // Outward normal of the wing surface
    const nx = -side * sinT;
    const ny = cosT;

    for (let r = 0; r < rowsPerWing; r++) {
      const slopeDist = 0.34 + panelSpanSlope / 2 + r * (panelSpanSlope + panelGapSlope);
      const baseX = side * slopeDist * cosT;
      const baseY = CANOPY_DIMS.valleyHeightM + slopeDist * sinT + 0.145;

      for (let c = 0; c < panelsAlongZ; c++) {
        const pz = zStart + c * (panelWidthZ + panelGapZ);

        // Aluminum Frame
        dummy.position.set(baseX, baseY, pz);
        dummy.rotation.set(0, 0, side * tiltRad);
        dummy.updateMatrix();
        frameInst.setMatrixAt(idx, dummy.matrix);

        // Front Monocrystalline Glass (shifted +0.022m along wing normal)
        dummy.position.set(baseX + nx * 0.022, baseY + ny * 0.022, pz);
        dummy.updateMatrix();
        frontInst.setMatrixAt(idx, dummy.matrix);

        // Rear Bifacial Glass (shifted -0.022m along wing normal)
        dummy.position.set(baseX - nx * 0.022, baseY - ny * 0.022, pz);
        dummy.updateMatrix();
        backInst.setMatrixAt(idx, dummy.matrix);

        idx++;
      }
    }
  }
  frameInst.instanceMatrix.needsUpdate = true;
  frontInst.instanceMatrix.needsUpdate = true;
  backInst.instanceMatrix.needsUpdate = true;
  proceduralCanopyGroup.add(frameInst, frontInst, backInst);

  // Recessed 3500K Linear LED Strips along canopy eaves & central valley
  const ledHousingGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.045, CANOPY_DIMS.roofLengthM - 0.6));
  const ledLensGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.025, CANOPY_DIMS.roofLengthM - 0.7));
  const ledPositionsX = [-5.28, -0.40, 0.40, 5.28];

  for (const lx of ledPositionsX) {
    const side = lx < 0 ? -1 : 1;
    const yBase = getWingHeightAtX(Math.abs(lx)) - 0.025;

    const housing = new THREE.Mesh(ledHousingGeo, steelDarkMat);
    housing.position.set(lx, yBase + 0.015, 0);
    housing.rotation.z = side * tiltRad;
    proceduralCanopyGroup.add(housing);

    const lens = new THREE.Mesh(ledLensGeo, ledStripMat);
    lens.position.set(lx, yBase - 0.008, 0);
    lens.rotation.z = side * tiltRad;
    proceduralCanopyGroup.add(lens);
  }

  // Warm 3500K Under-Canopy PointLights (switched on in Night Mode)
  const nightLedLights: THREE.PointLight[] = [];
  const lightZPoints = [-11.0, -3.6, 3.6, 11.0];
  for (const lz of lightZPoints) {
    for (const lx of [-2.85, 2.85]) {
      const pl = new THREE.PointLight(0xffd79b, 0, 18.5, 1.45);
      pl.position.set(lx, 2.66, lz);
      proceduralCanopyGroup.add(pl);
      nightLedLights.push(pl);
    }
  }

  // =========================================================================
  // 2. PARKING LOT CONTEXT (Asphalt, Yellow Bay Lines, Wheel Stops, 6 Cars)
  // =========================================================================
  const parkingContextGroup = new THREE.Group();
  parkingContextGroup.name = 'SebhaParkingContext';
  scene.add(parkingContextGroup);

  const asphaltTex = trackTex(createAsphaltTexture());
  asphaltTex.anisotropy = Math.min(8, maxAnisotropy);
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: asphaltTex,
      roughness: 0.90,
      metalness: 0.04,
    })
  );

  // Main Asphalt Apron
  const asphaltPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(54, 62)), asphaltMat);
  asphaltPlane.rotation.x = -Math.PI / 2;
  asphaltPlane.position.y = 0;
  asphaltPlane.receiveShadow = castShadows;
  parkingContextGroup.add(asphaltPlane);

  // Outer Sebha Desert Surround / Studio Floor Skirt
  const desertSkirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8a477,
      roughness: 0.96,
      metalness: 0.02,
    })
  );
  const desertSkirt = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(240, 240)), desertSkirtMat);
  desertSkirt.rotation.x = -Math.PI / 2;
  desertSkirt.position.y = -0.025;
  parkingContextGroup.add(desertSkirt);

  // Yellow Airport Parking Bay Markings (10 bays per side = 20 double-row bays)
  const yellowPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.76,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const bayCount = CANOPY_DIMS.baysPerSide;
  const bayWidth = CANOPY_DIMS.bayWidthM;
  const bayDepth = CANOPY_DIMS.bayDepthM;
  const islandHalf = CANOPY_DIMS.centerIslandHalfWidthM;
  const baysTotalZ = bayCount * bayWidth;
  const bayZ0 = -baysTotalZ / 2;

  const lineThick = 0.11;
  const bayLineGeo = trackGeo(new THREE.PlaneGeometry(bayDepth, lineThick));
  const longitudinalLineGeo = trackGeo(new THREE.PlaneGeometry(lineThick, baysTotalZ + lineThick));

  // Center safety island twin longitudinal yellow lines
  for (const sx of [-islandHalf, islandHalf]) {
    const cLine = new THREE.Mesh(longitudinalLineGeo, yellowPaintMat);
    cLine.rotation.x = -Math.PI / 2;
    cLine.position.set(sx, 0.012, 0);
    parkingContextGroup.add(cLine);
  }

  // Bay divider lines (11 dividers per side -> 10 bays per side, 20 total)
  for (const side of [-1, 1]) {
    const lineCenterX = side * (islandHalf + bayDepth / 2);
    for (let i = 0; i <= bayCount; i++) {
      const lz = bayZ0 + i * bayWidth;
      const divider = new THREE.Mesh(bayLineGeo, yellowPaintMat);
      divider.rotation.x = -Math.PI / 2;
      divider.position.set(lineCenterX, 0.012, lz);
      parkingContextGroup.add(divider);
    }
  }

  // Sleek dark architectural wheel stops inside each bay (InstancedMesh)
  const wheelStopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.85, metalness: 0.08 })
  );
  const wheelStopGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.095, 1.68));
  const wheelStops = new THREE.InstancedMesh(wheelStopGeo, wheelStopMat, bayCount * 2);
  let wsIdx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < bayCount; i++) {
      const bz = bayZ0 + (i + 0.5) * bayWidth;
      dummy.position.set(side * (islandHalf + 0.85), 0.055, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      wheelStops.setMatrixAt(wsIdx++, dummy.matrix);
    }
  }
  wheelStops.instanceMatrix.needsUpdate = true;
  parkingContextGroup.add(wheelStops);

  // 6 Minimalist Modern Sedans & SUVs Parked Under Both Wings for Real-World Scale
  const contactShadowTex = trackTex(createContactShadowTexture());
  const parkedCarsSpec: {
    side: -1 | 1;
    bayIndex: number;
    isSuv: boolean;
    color: number;
    yawJitter: number;
  }[] = [
    { side: -1, bayIndex: 1, isSuv: true, color: 0xe2e8f0, yawJitter: 0.02 }, // Pearl White SUV
    { side: -1, bayIndex: 4, isSuv: false, color: 0x334155, yawJitter: -0.025 }, // Graphite Sedan
    { side: -1, bayIndex: 7, isSuv: true, color: 0x94a3b8, yawJitter: 0.015 }, // Titanium Silver SUV
    { side: 1, bayIndex: 2, isSuv: false, color: 0xd6d3d1, yawJitter: -0.02 }, // Desert Champagne Sedan
    { side: 1, bayIndex: 5, isSuv: true, color: 0x1e293b, yawJitter: 0.03 }, // Midnight Navy SUV
    { side: 1, bayIndex: 8, isSuv: false, color: 0xf1f5f9, yawJitter: -0.015 }, // Silver-White Sedan
  ];

  for (const spec of parkedCarsSpec) {
    const vehicle = buildVehicle(
      spec.isSuv,
      spec.color,
      contactShadowTex,
      geometriesToTrack,
      materialsToTrack,
      castShadows
    );
    const bz = bayZ0 + (spec.bayIndex + 0.5) * bayWidth;
    const bx = spec.side * (islandHalf + 3.05);
    vehicle.position.set(bx, 0, bz);
    // Face nose-in toward central column spine
    vehicle.rotation.y = (spec.side === 1 ? Math.PI : 0) + spec.yawJitter;
    parkingContextGroup.add(vehicle);
  }

  // =========================================================================
  // 3. CUSTOM GLB/GLTF MOUNT POINT
  // =========================================================================
  const customModelMount = new THREE.Group();
  customModelMount.name = 'CustomGlbMount';
  scene.add(customModelMount);

  // =========================================================================
  // 4. LIGHTING RIG (Sun Key + Hemisphere Sky/Ground + Fill)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x78624a, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
  sunLight.position.set(22, 28, 16);
  if (castShadows) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 82;
    const d = 24;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
  rimLight.position.set(-18, 12, -16);
  scene.add(rimLight);

  // =========================================================================
  // 5. ENVIRONMENT SWITCHING (Day/Night LEDs + Desert/Studio Backdrop)
  // =========================================================================
  const applyEnvironment = (lighting: CanopyLightingMode, backdrop: CanopyBackdropMode) => {
    const isNight = lighting === 'night';
    const isStudio = backdrop === 'studio';

    if (isNight) {
      const bgHex = isStudio ? 0x050810 : 0x070b14;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, 0.011);

      hemiLight.color.setHex(0x1e3a5f);
      hemiLight.groundColor.setHex(0x14100c);
      hemiLight.intensity = 0.42;

      sunLight.color.setHex(0x6488b8); // Subtle cool moonlight key
      sunLight.intensity = 0.45;
      sunLight.position.set(-16, 24, 18);

      rimLight.color.setHex(0x38bdf8);
      rimLight.intensity = 0.25;

      ledStripMat.emissive.setHex(0xffd28a);
      ledStripMat.emissiveIntensity = 3.2;
      for (const pl of nightLedLights) {
        pl.intensity = 11.5;
      }

      desertSkirtMat.color.setHex(isStudio ? 0x090d16 : 0x18171a);
      scene.environmentIntensity = 0.28;
    } else {
      // Bright Sebha Desert Daylight OR Clean Dark Architectural Studio
      const bgHex = isStudio ? 0x0b1120 : 0xc8d9ea;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, isStudio ? 0.008 : 0.0055);

      hemiLight.color.setHex(isStudio ? 0xcbd5e1 : 0xe0f2fe);
      hemiLight.groundColor.setHex(isStudio ? 0x1e293b : 0xa68966);
      hemiLight.intensity = isStudio ? 0.85 : 1.05;

      sunLight.color.setHex(0xfff5e4);
      sunLight.intensity = isStudio ? 2.15 : 2.55;
      sunLight.position.set(22, 28, 16);

      rimLight.color.setHex(0x93c5fd);
      rimLight.intensity = 0.6;

      ledStripMat.emissive.setHex(0xffd79b);
      ledStripMat.emissiveIntensity = 0.12;
      for (const pl of nightLedLights) {
        pl.intensity = 0;
      }

      desertSkirtMat.color.setHex(isStudio ? 0x0d1322 : 0xc7a376);
      scene.environmentIntensity = isStudio ? 0.85 : 0.95;
    }
  };

  // =========================================================================
  // 6. DYNAMIC LONGi Hi-MO 9 PANEL TEXTURE LOADER (AUTO-CROPS WHITE MARGINS)
  // =========================================================================
  let activeLoadedPanelTex: THREE.Texture | null = null;
  let loadRequestCounter = 0;

  const setPanelFrontTexture = (url: string, onLoaded?: () => void) => {
    const reqId = ++loadRequestCounter;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (reqId !== loadRequestCounter) return;
      try {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) return;

        // Probe offscreen canvas to trim any bright white studio margin around the panel
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = iw;
        probeCanvas.height = ih;
        const probeCtx = probeCanvas.getContext('2d');
        if (!probeCtx) return;
        probeCtx.drawImage(img, 0, 0);

        const imgData = probeCtx.getImageData(0, 0, iw, ih);
        const bounds = detectImageContentBounds(imgData.data, iw, ih);
        // Trim 2.5% inside the detected edge to remove studio anti-aliased white border
        const padX = Math.round(bounds.width * 0.025);
        const padY = Math.round(bounds.height * 0.025);
        const sx = Math.min(iw - 2, bounds.x + padX);
        const sy = Math.min(ih - 2, bounds.y + padY);
        const sw = Math.max(2, bounds.width - padX * 2);
        const sh = Math.max(2, bounds.height - padY * 2);

        // Target landscape canvas (512x256) matching panelSpanSlope (2.48m X) x panelWidthZ (1.135m Z)
        const outCanvas = document.createElement('canvas');
        outCanvas.width = 512;
        outCanvas.height = 256;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) return;

        if (sh > sw) {
          // Rotate portrait module image 90deg so long axis aligns along the wing slope
          outCtx.save();
          outCtx.translate(outCanvas.width / 2, outCanvas.height / 2);
          outCtx.rotate(Math.PI / 2);
          outCtx.drawImage(
            probeCanvas,
            sx,
            sy,
            sw,
            sh,
            -outCanvas.height / 2,
            -outCanvas.width / 2,
            outCanvas.height,
            outCanvas.width
          );
          outCtx.restore();
        } else {
          outCtx.drawImage(probeCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
        }

        // Subtle deep-blue monocrystalline glazing tint so panels read richly in desert sun
        outCtx.fillStyle = 'rgba(8, 22, 48, 0.34)';
        outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);

        const tex = new THREE.CanvasTexture(outCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        if (activeLoadedPanelTex) {
          activeLoadedPanelTex.dispose();
        }
        activeLoadedPanelTex = tex;
        solarFrontMat.map = tex;
        solarFrontMat.needsUpdate = true;
        onLoaded?.();
      } catch {
        // Keep sharp procedural Hi-MO 9 silicon fallback if canvas readback fails
      }
    };
    img.src = url;
  };

  // Initial default environment (Daylight + Dark Architectural Studio blending cleanly with #070B14)
  applyEnvironment('day', 'studio');

  const dispose = () => {
    loadRequestCounter++;
    if (activeLoadedPanelTex) {
      activeLoadedPanelTex.dispose();
      activeLoadedPanelTex = null;
    }
    for (const g of geometriesToTrack) g.dispose();
    for (const m of materialsToTrack) m.dispose();
    for (const t of texturesToTrack) t.dispose();
  };

  return {
    proceduralCanopyGroup,
    parkingContextGroup,
    customModelMount,
    applyEnvironment,
    setPanelFrontTexture,
    dispose,
  };
}
