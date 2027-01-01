import type {
  Animation,
  Bone,
  Project,
  SpriteSlot,
  Transform,
  WorldTransform,
} from "../types";
import { sampleBoneTrack, sampleSpriteTrack } from "./interpolate";
import { DEG, rotatePoint } from "./math";

export function getBoneLocal(
  bone: Bone,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
): Transform {
  if (!useAnimation || !animation) return bone.rest;
  return sampleBoneTrack(animation.boneTracks[bone.id], time, bone.rest);
}

export function computeWorldTransforms(
  bones: Bone[],
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
): Map<string, WorldTransform> {
  const byId = new Map(bones.map((b) => [b.id, b]));
  const result = new Map<string, WorldTransform>();
  const visiting = new Set<string>();

  function resolve(id: string): WorldTransform {
    const cached = result.get(id);
    if (cached) return cached;
    if (visiting.has(id)) {
      throw new Error(`Bone cycle detected at ${id}`);
    }
    visiting.add(id);
    const bone = byId.get(id);
    if (!bone) {
      visiting.delete(id);
      throw new Error(`Missing bone ${id}`);
    }
    const local = getBoneLocal(bone, animation, time, useAnimation);
    let worldX = local.x;
    let worldY = local.y;
    let worldRotation = local.rotation;
    let worldScaleX = local.scaleX;
    let worldScaleY = local.scaleY;

    if (bone.parentId) {
      const parent = resolve(bone.parentId);
      const parentBone = byId.get(bone.parentId)!;
      const along = rotatePoint(
        { x: parentBone.length * parent.worldScaleX, y: 0 },
        parent.worldRotation,
      );
      // Child origin is relative to parent tip by default via rest.x/y,
      // but also allow offset from parent origin using local x/y in parent space.
      const offset = rotatePoint(
        { x: local.x * parent.worldScaleX, y: local.y * parent.worldScaleY },
        parent.worldRotation,
      );
      worldX = parent.worldX + offset.x;
      worldY = parent.worldY + offset.y;
      // If rest/local places child at tip, artists often set x=parent.length.
      // Keep both: world position from parent origin + local offset.
      void along;
      worldRotation = parent.worldRotation + local.rotation;
      worldScaleX = parent.worldScaleX * local.scaleX;
      worldScaleY = parent.worldScaleY * local.scaleY;
    }

    const tip = rotatePoint(
      { x: bone.length * worldScaleX, y: 0 },
      worldRotation,
    );
    const wt: WorldTransform = {
      ...local,
      worldX,
      worldY,
      worldRotation,
      worldScaleX,
      worldScaleY,
      tipX: worldX + tip.x,
      tipY: worldY + tip.y,
    };
    result.set(id, wt);
    visiting.delete(id);
    return wt;
  }

  for (const bone of bones) resolve(bone.id);
  return result;
}

export function getSpriteWorld(
  sprite: SpriteSlot,
  boneWorld: Map<string, WorldTransform>,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
): {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  visible: boolean;
} {
  const sampled = useAnimation && animation
    ? sampleSpriteTrack(animation.spriteTracks[sprite.id], time, sprite.local)
    : { transform: sprite.local, visible: sprite.visible };

  const local = sampled.transform;
  if (!sprite.boneId) {
    return {
      x: local.x,
      y: local.y,
      rotation: local.rotation,
      scaleX: local.scaleX,
      scaleY: local.scaleY,
      visible: sampled.visible && sprite.visible,
    };
  }
  const bone = boneWorld.get(sprite.boneId);
  if (!bone) {
    return {
      x: local.x,
      y: local.y,
      rotation: local.rotation,
      scaleX: local.scaleX,
      scaleY: local.scaleY,
      visible: sampled.visible && sprite.visible,
    };
  }
  const offset = rotatePoint(
    { x: local.x * bone.worldScaleX, y: local.y * bone.worldScaleY },
    bone.worldRotation,
  );
  return {
    x: bone.worldX + offset.x,
    y: bone.worldY + offset.y,
    rotation: bone.worldRotation + local.rotation,
    scaleX: bone.worldScaleX * local.scaleX,
    scaleY: bone.worldScaleY * local.scaleY,
    visible: sampled.visible && sprite.visible,
  };
}

export function getActiveAnimation(project: Project): Animation | null {
  return project.animations.find((a) => a.id === project.activeAnimationId) ?? project.animations[0] ?? null;
}

export function boneChildren(bones: Bone[], parentId: string | null): Bone[] {
  return bones.filter((b) => b.parentId === parentId);
}

export function collectDescendants(bones: Bone[], rootId: string): string[] {
  const ids: string[] = [];
  const walk = (id: string) => {
    for (const child of bones.filter((b) => b.parentId === id)) {
      ids.push(child.id);
      walk(child.id);
    }
  };
  walk(rootId);
  return ids;
}

export function hitTestBone(
  world: Map<string, WorldTransform>,
  bones: Bone[],
  x: number,
  y: number,
  threshold = 10,
): string | null {
  let best: string | null = null;
  let bestDist = threshold;
  for (const bone of bones) {
    const w = world.get(bone.id);
    if (!w) continue;
    const d = distanceToSegment(x, y, w.worldX, w.worldY, w.tipX, w.tipY);
    if (d < bestDist) {
      bestDist = d;
      best = bone.id;
    }
  }
  return best;
}

export function worldDeltaToLocal(
  rotation: number,
  scaleX: number,
  scaleY: number,
  dx: number,
  dy: number,
): { x: number; y: number } {
  const r = -rotation * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return { x: rx / (scaleX || 1e-6), y: ry / (scaleY || 1e-6) };
}

export function boneHasSelectedAncestor(
  bone: Bone,
  selectedBoneIds: Set<string>,
  bonesById: Map<string, Bone>,
): boolean {
  let parentId = bone.parentId;
  while (parentId) {
    if (selectedBoneIds.has(parentId)) return true;
    parentId = bonesById.get(parentId)?.parentId ?? null;
  }
  return false;
}

function rectNorm(x0: number, y0: number, x1: number, y1: number) {
  return {
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minY: Math.min(y0, y1),
    maxY: Math.max(y0, y1),
  };
}

function pointInRect(
  x: number,
  y: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
) {
  return x >= minX && x <= maxX && y >= minY && y <= maxY;
}

function segmentHitsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
) {
  if (
    pointInRect(x1, y1, minX, maxX, minY, maxY) ||
    pointInRect(x2, y2, minX, maxX, minY, maxY)
  ) {
    return true;
  }
  const edges: Array<[number, number, number, number]> = [
    [minX, minY, maxX, minY],
    [maxX, minY, maxX, maxY],
    [maxX, maxY, minX, maxY],
    [minX, maxY, minX, minY],
  ];
  return edges.some(([ax, ay, bx, by]) =>
    segmentsIntersect(x1, y1, x2, y2, ax, ay, bx, by),
  );
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
) {
  const orient = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number,
  ) => (qy - py) * (rx - qx) - (qx - px) * (ry - qy);
  const onSeg = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number,
  ) =>
    Math.min(px, rx) <= qx &&
    qx <= Math.max(px, rx) &&
    Math.min(py, ry) <= qy &&
    qy <= Math.max(py, ry);
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  if (o1 === 0 && onSeg(ax, ay, cx, cy, bx, by)) return true;
  if (o2 === 0 && onSeg(ax, ay, dx, dy, bx, by)) return true;
  if (o3 === 0 && onSeg(cx, cy, ax, ay, dx, dy)) return true;
  if (o4 === 0 && onSeg(cx, cy, bx, by, dx, dy)) return true;
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function aabbHitsRect(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  rMinX: number,
  rMaxX: number,
  rMinY: number,
  rMaxY: number,
) {
  return minX <= rMaxX && maxX >= rMinX && minY <= rMaxY && maxY >= rMinY;
}

/** Bones whose segment intersects an axis-aligned world rect. */
export function bonesInRect(
  world: Map<string, WorldTransform>,
  bones: Bone[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): string[] {
  const { minX, maxX, minY, maxY } = rectNorm(x0, y0, x1, y1);
  const hits: string[] = [];
  for (const bone of bones) {
    const w = world.get(bone.id);
    if (!w) continue;
    if (segmentHitsRect(w.worldX, w.worldY, w.tipX, w.tipY, minX, maxX, minY, maxY)) {
      hits.push(bone.id);
    }
  }
  return hits;
}

/** Sprites whose drawn bounds intersect an axis-aligned world rect. */
export function spritesInRect(
  sprites: SpriteSlot[],
  boneWorld: Map<string, WorldTransform>,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): string[] {
  const { minX, maxX, minY, maxY } = rectNorm(x0, y0, x1, y1);
  const hits: string[] = [];
  for (const sprite of sprites) {
    const w = getSpriteWorld(sprite, boneWorld, animation, time, useAnimation);
    if (!w.visible) continue;
    const corners = spriteWorldCorners(sprite, w);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    if (
      aabbHitsRect(
        Math.min(...xs),
        Math.max(...xs),
        Math.min(...ys),
        Math.max(...ys),
        minX,
        maxX,
        minY,
        maxY,
      )
    ) {
      hits.push(sprite.id);
    }
  }
  return hits;
}

function spriteWorldCorners(
  sprite: SpriteSlot,
  world: {
    x: number;
    y: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
  },
) {
  const left = -sprite.width * sprite.pivotX;
  const top = -sprite.height * sprite.pivotY;
  const locals = [
    { x: left, y: top },
    { x: left + sprite.width, y: top },
    { x: left + sprite.width, y: top + sprite.height },
    { x: left, y: top + sprite.height },
  ];
  return locals.map((p) => {
    const sx = p.x * world.scaleX;
    const sy = p.y * world.scaleY;
    const r = world.rotation * DEG;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return {
      x: world.x + sx * c - sy * s,
      y: world.y + sx * s + sy * c,
    };
  });
}

function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function hitTestSprite(
  sprites: SpriteSlot[],
  boneWorld: Map<string, WorldTransform>,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
  x: number,
  y: number,
): string | null {
  const sorted = [...sprites].sort((a, b) => b.zIndex - a.zIndex);
  for (const sprite of sorted) {
    const w = getSpriteWorld(sprite, boneWorld, animation, time, useAnimation);
    if (!w.visible) continue;
    const local = worldToLocal(x, y, w.x, w.y, w.rotation, w.scaleX, w.scaleY);
    const left = -sprite.width * sprite.pivotX;
    const top = -sprite.height * sprite.pivotY;
    if (
      local.x >= left &&
      local.x <= left + sprite.width &&
      local.y >= top &&
      local.y <= top + sprite.height
    ) {
      return sprite.id;
    }
  }
  return null;
}

function worldToLocal(
  px: number,
  py: number,
  ox: number,
  oy: number,
  rotation: number,
  scaleX: number,
  scaleY: number,
) {
  const dx = px - ox;
  const dy = py - oy;
  const r = -rotation * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return { x: rx / (scaleX || 1e-6), y: ry / (scaleY || 1e-6) };
}
