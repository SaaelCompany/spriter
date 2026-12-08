import type { Bone, Transform, WorldTransform } from "../types";
import { angleBetween, clamp, dist } from "./math";

/**
 * Two-bone CCD-style IK: moves end effector toward target by adjusting
 * child then parent rotations in parent-local space.
 */
export function solveTwoBoneIK(
  parent: Bone,
  child: Bone,
  parentWorld: WorldTransform,
  childWorld: WorldTransform,
  target: { x: number; y: number },
  parentLocal: Transform,
  childLocal: Transform,
): { parent: Transform; child: Transform } {
  const pLen = Math.max(1, parent.length * Math.abs(parentWorld.worldScaleX));
  const cLen = Math.max(1, child.length * Math.abs(childWorld.worldScaleX));
  const reach = dist({ x: parentWorld.worldX, y: parentWorld.worldY }, target);
  const maxReach = pLen + cLen;
  const minReach = Math.abs(pLen - cLen);
  const clampedReach = clamp(reach, minReach + 0.01, maxReach - 0.01);

  // Law of cosines for interior angle at parent joint (world)
  const cosA = clamp(
    (pLen * pLen + clampedReach * clampedReach - cLen * cLen) /
      (2 * pLen * clampedReach),
    -1,
    1,
  );
  const angleA = Math.acos(cosA) * (180 / Math.PI);

  const cosB = clamp(
    (pLen * pLen + cLen * cLen - clampedReach * clampedReach) / (2 * pLen * cLen),
    -1,
    1,
  );
  const angleB = Math.acos(cosB) * (180 / Math.PI);

  const baseAngle = angleBetween(
    { x: parentWorld.worldX, y: parentWorld.worldY },
    target,
  );

  // Prefer elbow bend based on current child offset side
  const currentCross =
    (childWorld.worldX - parentWorld.worldX) * (target.y - parentWorld.worldY) -
    (childWorld.worldY - parentWorld.worldY) * (target.x - parentWorld.worldX);
  const bend = currentCross >= 0 ? 1 : -1;

  const parentWorldRot = baseAngle - bend * angleA;
  const childWorldRot = parentWorldRot + bend * (180 - angleB);

  // Convert world rotations to local
  let parentBase = 0;
  // parentWorld.worldRotation = parentBase + parentLocal.rotation (approx for root)
  // For nested bones, parent of `parent` contributes base.
  // We derive local = desiredWorld - (currentWorld - currentLocal)
  const parentWorldBase = parentWorld.worldRotation - parentLocal.rotation;
  const childWorldBase = childWorld.worldRotation - childLocal.rotation;

  void parentBase;
  return {
    parent: {
      ...parentLocal,
      rotation: parentWorldRot - parentWorldBase,
    },
    child: {
      ...childLocal,
      rotation: childWorldRot - childWorldBase,
    },
  };
}

export function findIkChain(
  bones: Bone[],
  tipId: string,
): { parent: Bone; child: Bone } | null {
  const child = bones.find((b) => b.id === tipId);
  if (!child?.parentId) return null;
  const parent = bones.find((b) => b.id === child.parentId);
  if (!parent) return null;
  return { parent, child };
}
