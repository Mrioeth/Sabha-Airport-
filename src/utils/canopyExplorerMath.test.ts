import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANOPY_CAMERA_PRESETS,
  CANOPY_DIMS,
  clampCameraHeight,
  clampWalkPitch,
  computeModelNormalization,
  computeYawPitchFromLook,
  getWingHeightAtX,
  stepWalkCamera,
} from './canopyExplorerMath.ts';

describe('canopyExplorerMath', () => {
  it('defines 4 symmetric curved Y-columns and 20 double-row parking bays', () => {
    assert.equal(CANOPY_DIMS.columnZPositions.length, 4);
    assert.equal(CANOPY_DIMS.columnZPositions[0], -CANOPY_DIMS.columnZPositions[3]);
    assert.equal(CANOPY_DIMS.columnZPositions[1], -CANOPY_DIMS.columnZPositions[2]);
    assert.equal(CANOPY_DIMS.baysPerSide * 2, 20);
  });

  it('computes butterfly 8-degree V-wing elevation rising outward from central valley', () => {
    const valleyY = getWingHeightAtX(0);
    const eaveY = getWingHeightAtX(CANOPY_DIMS.wingHalfSpanM);
    assert.equal(valleyY, CANOPY_DIMS.valleyHeightM);
    assert.ok(eaveY > valleyY + 0.7 && eaveY < valleyY + 0.9, `Expected ~0.79m rise, got ${eaveY - valleyY}`);
    assert.equal(getWingHeightAtX(-3.2), getWingHeightAtX(3.2));
  });

  it('keeps all camera presets above ground and walk preset at 1.7m eye level', () => {
    for (const preset of Object.values(CANOPY_CAMERA_PRESETS)) {
      assert.ok(preset.position[1] >= CANOPY_DIMS.minCameraYM);
    }
    assert.equal(CANOPY_CAMERA_PRESETS.walk.mode, 'walk');
    assert.equal(CANOPY_CAMERA_PRESETS.walk.position[1], 1.7);
  });

  it('steps walk camera forward along yaw=0 (-Z) and clamps ground height and bounds', () => {
    const start = { x: 0, y: 0.1, z: 10, yaw: 0, pitch: 0 };
    const next = stepWalkCamera(start, { forward: 1, right: 0, dtSec: 0.1, speedMps: 5 });
    assert.ok(Math.abs(next.z - 9.5) < 1e-6);
    assert.ok(Math.abs(next.x) < 1e-6);
    assert.ok(next.y >= CANOPY_DIMS.walkEyeHeightM);
    assert.equal(clampCameraHeight(-2), CANOPY_DIMS.minCameraYM);

    // Verify boundary clamping
    const edge = stepWalkCamera(
      { x: 22.9, y: 1.7, z: -26.9, yaw: 0, pitch: 0 },
      { forward: 1, right: 1, dtSec: 0.1, speedMps: 10 }
    );
    assert.ok(edge.x <= CANOPY_DIMS.roamBoundXM);
    assert.ok(edge.z >= -CANOPY_DIMS.roamBoundZM);
  });

  it('clamps walk pitch to prevent vertical gimbal flip and computes look yaw/pitch', () => {
    assert.equal(clampWalkPitch(3.0), CANOPY_DIMS.maxWalkPitchRad);
    assert.equal(clampWalkPitch(-3.0), -CANOPY_DIMS.maxWalkPitchRad);

    const { yaw, pitch } = computeYawPitchFromLook([0, 1.7, 10], [0, 1.7, 0]);
    assert.ok(Math.abs(yaw) < 1e-6);
    assert.ok(Math.abs(pitch) < 1e-6);
  });

  it('normalizes imported GLB bounding boxes to center X/Z and rest flush at Y=0', () => {
    const norm = computeModelNormalization(
      { x: 56, y: 8, z: 20 },
      { x: 10, y: 6, z: -4 },
      2,
      28
    );
    assert.equal(norm.scale, 0.5);
    assert.equal(norm.offsetX, -5);
    assert.equal(norm.offsetY, -1); // minY * scale = 1 -> offset -1 grounds it at y=0
    assert.equal(norm.offsetZ, 2);
  });
});
