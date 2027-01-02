import { degToRad, radToDeg } from "./transforms";

export interface IKResult {
  bone1Rotation: number; // world rotation for root bone
  bone2Rotation: number; // local rotation for child bone
}

/**
 * Solve 2-bone IK using law of cosines.
 * bone1 is the root (shoulder/hip), bone2 is its child (elbow/knee).
 * Target is the world-space target position.
 * Returns world rotation for bone1 and LOCAL rotation for bone2.
 */
export function solveIK2Bone(
  rootWorldX: number,
  rootWorldY: number,
  bone1Length: number,
  bone2Length: number,
  targetX: number,
  targetY: number,
  flip: boolean = false
): IKResult {
  const dx = targetX - rootWorldX;
  const dy = targetY - rootWorldY;
  const dist = Math.hypot(dx, dy);

  const l1 = bone1Length;
  const l2 = bone2Length;

  // Clamp target to reachable range
  const maxReach = l1 + l2;
  const minReach = Math.abs(l1 - l2);

  let eff_dist = dist;
  if (dist > maxReach) eff_dist = maxReach;
  if (dist < minReach) eff_dist = minReach;

  // Angle of the vector from root to target
  const angleToTarget = radToDeg(Math.atan2(dy, dx));

  // Law of cosines to find angle at bone1 joint
  const cosAngle1 = (l1 * l1 + eff_dist * eff_dist - l2 * l2) / (2 * l1 * eff_dist);
  const angle1 = radToDeg(Math.acos(Math.max(-1, Math.min(1, cosAngle1))));

  // Law of cosines to find angle at bone2 (elbow) joint
  const cosAngle2 = (l1 * l1 + l2 * l2 - eff_dist * eff_dist) / (2 * l1 * l2);
  const angle2 = radToDeg(Math.acos(Math.max(-1, Math.min(1, cosAngle2))));

  const sign = flip ? -1 : 1;

  const bone1WorldRot = angleToTarget - sign * angle1;
  // bone2 local rotation relative to bone1 (when bone1 is pointing along bone1WorldRot)
  const bone2LocalRot = sign * (180 - angle2);

  return {
    bone1Rotation: bone1WorldRot,
    bone2Rotation: bone2LocalRot,
  };
}
