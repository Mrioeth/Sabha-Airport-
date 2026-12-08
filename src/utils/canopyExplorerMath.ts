export type CanopyCameraPresetId = 'orbit' | 'walk' | 'side' | 'top';
export type CanopyControlMode = 'orbit' | 'walk';
export type CanopyLightingMode = 'day' | 'night';
export type CanopyBackdropMode = 'desert' | 'studio';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPresetSpec {
  id: CanopyCameraPresetId;
  mode: CanopyControlMode;
  position: [number, number, number];
  target: [number, number, number];
}

export const CANOPY_DIMS = {
  /** Longitudinal Z positions for the 4 identical symmetric curved Y-columns (meters). */
  columnZPositions: [-10.5, -3.5, 3.5, 10.5] as readonly number[],
  /** Total roof length along Z (meters). */
  roofLengthM: 30.0,
  /** Half-span of one butterfly wing along X from central valley to outer eave (meters). */
  wingHalfSpanM: 5.65,
  /** Total roof span across both wings (meters). */
  totalSpanM: 11.3,
  /** Butterfly V-roof upward tilt angle in degrees. */
  tiltDeg: 8,
  /** Height of central valley gutter underside above asphalt (meters). */
  valleyHeightM: 2.86,
  /** Double-row parking bays per side (10 x 2 = 20 bays total). */
  baysPerSide: 10,
  /** Width of each parking bay along Z (meters). */
  bayWidthM: 2.7,
  /** Depth of each parking bay along X (meters). */
  bayDepthM: 5.2,
  /** Half-width of central steel column island along X (meters). */
  centerIslandHalfWidthM: 0.55,
  /** Eye height for Walk-Through mode (meters). */
  walkEyeHeightM: 1.7,
  /** Hard lower bound above asphalt plane to prevent ground clipping (meters). */
  minCameraYM: 0.4,
  /** Free-roam horizontal bounds on asphalt lot (meters). */
  roamBoundXM: 23,
  roamBoundZM: 27,
  /** Pitch clamp for Walk-Through look-around (radians). */
  maxWalkPitchRad: 1.18,
} as const;

export const CANOPY_CAMERA_PRESETS: Record<CanopyCameraPresetId, CameraPresetSpec> = {
  orbit: {
    id: 'orbit',
    mode: 'orbit',
    position: [15.8, 8.8, 21.2],
    target: [0, 2.1, 0],
  },
  walk: {
    id: 'walk',
    mode: 'walk',
    position: [1.45, CANOPY_DIMS.walkEyeHeightM, 17.8],
    target: [0.35, 2.05, -5.0],
  },
  side: {
    id: 'side',
    mode: 'orbit',
    position: [0.0, 3.15, 23.2],
    target: [0, 2.55, 0],
  },
  top: {
    id: 'top',
    mode: 'orbit',
    position: [0.01, 39.5, 12.5],
    target: [0, 2.0, 0],
  },
};

export interface WalkState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface WalkInput {
  /** +1 = forward (W/Up), -1 = backward (S/Down) */
  forward: number;
  /** +1 = strafe right (D/Right), -1 = strafe left (A/Left) */
  right: number;
  /** Elapsed frame delta in seconds (clamped defensively). */
  dtSec: number;
  /** Movement speed in meters/second. */
  speedMps?: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function clampCameraHeight(y: number): number {
  return Math.max(CANOPY_DIMS.minCameraYM, y);
}

export function clampWalkPitch(pitchRad: number): number {
  return clamp(pitchRad, -CANOPY_DIMS.maxWalkPitchRad, CANOPY_DIMS.maxWalkPitchRad);
}

/**
 * Computes initial yaw/pitch (YXZ Euler convention where yaw=0 faces -Z)
 * from a camera position and look target.
 */
export function computeYawPitchFromLook(
  pos: [number, number, number],
  target: [number, number, number]
): { yaw: number; pitch: number } {
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  const horiz = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dx, -dz);
  const pitch = clampWalkPitch(Math.atan2(dy, Math.max(1e-5, horiz)));
  return { yaw, pitch };
}

/**
 * Pure eye-level Walk-Through step function.
 * Moves horizontally along yaw basis, preserves 1.7m eye height (strictly >= 0.4m),
 * and clamps X/Z within the Sebha parking apron bounds.
 */
export function stepWalkCamera(state: WalkState, input: WalkInput): WalkState {
  const dt = clamp(input.dtSec, 0, 0.1);
  const speed = input.speedMps ?? 5.4;

  let fwd = input.forward;
  let rgt = input.right;
  const mag = Math.hypot(fwd, rgt);
  if (mag > 1) {
    fwd /= mag;
    rgt /= mag;
  }

  // Three.js camera forward vector for YXZ rotation (0, yaw, 0) is (-sin(yaw), 0, -cos(yaw))
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);

  const moveX = (-sinY * fwd + cosY * rgt) * speed * dt;
  const moveZ = (-cosY * fwd - sinY * rgt) * speed * dt;

  return {
    x: clamp(state.x + moveX, -CANOPY_DIMS.roamBoundXM, CANOPY_DIMS.roamBoundXM),
    y: clampCameraHeight(Math.max(CANOPY_DIMS.walkEyeHeightM, state.y)),
    z: clamp(state.z + moveZ, -CANOPY_DIMS.roamBoundZM, CANOPY_DIMS.roamBoundZM),
    yaw: state.yaw,
    pitch: clampWalkPitch(state.pitch),
  };
}

/**
 * Computes roof surface height at a horizontal offset |x| from the central valley.
 */
export function getWingHeightAtX(absX: number): number {
  const tiltRad = (CANOPY_DIMS.tiltDeg * Math.PI) / 180;
  return CANOPY_DIMS.valleyHeightM + Math.abs(absX) * Math.tan(tiltRad);
}

export interface ModelNormalization {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

/**
 * Auto-scales and grounds an arbitrary imported .GLB/.GLTF bounding box so its largest
 * horizontal footprint matches `targetSpanM` (default 28m) and its lowest point rests at Y = 0.
 */
export function computeModelNormalization(
  size: Vec3Tuple,
  center: Vec3Tuple,
  minY: number,
  targetSpanM = 28
): ModelNormalization {
  const maxHorizontal = Math.max(size.x, size.z, size.y * 0.5, 1e-4);
  const scale = targetSpanM / maxHorizontal;
  return {
    scale,
    offsetX: -center.x * scale,
    offsetY: -minY * scale,
    offsetZ: -center.z * scale,
  };
}
