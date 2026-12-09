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

/** Bones whose joint or tip lies inside an axis-aligned world rect. */
export function bonesInRect(
  world: Map<string, WorldTransform>,
  bones: Bone[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): string[] {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const inside = (x: number, y: number) =>
    x >= minX && x <= maxX && y >= minY && y <= maxY;
  const hits: string[] = [];
  for (const bone of bones) {
    const w = world.get(bone.id);
    if (!w) continue;
    if (inside(w.worldX, w.worldY) || inside(w.tipX, w.tipY)) hits.push(bone.id);
  }
  return hits;
}

/** Sprites whose pivot lies inside an axis-aligned world rect. */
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
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const hits: string[] = [];
  for (const sprite of sprites) {
    const w = getSpriteWorld(sprite, boneWorld, animation, time, useAnimation);
    if (!w.visible) continue;
    if (w.x >= minX && w.x <= maxX && w.y >= minY && w.y <= maxY) {
      hits.push(sprite.id);
    }
  }
  return hits;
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
