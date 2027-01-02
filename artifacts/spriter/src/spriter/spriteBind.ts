import { SpriteSlot, SpriteTimelineKey, WorldTransform } from "./types";
import { degToRad } from "./transforms";

export const IDENTITY_WT: WorldTransform = {
  x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1,
};

export interface SpriteWorldPose {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export function spriteWorldPose(slot: Pick<SpriteSlot, "x" | "y" | "rotation" | "scaleX" | "scaleY">, boneWt: WorldTransform): SpriteWorldPose {
  const rotation = boneWt.rotation + slot.rotation;
  const scaleX = boneWt.scaleX * slot.scaleX;
  const scaleY = boneWt.scaleY * slot.scaleY;
  const rad = degToRad(rotation);
  const ox = slot.x * scaleX;
  const oy = slot.y * scaleY;
  return {
    x: boneWt.x + ox * Math.cos(rad) - oy * Math.sin(rad),
    y: boneWt.y + ox * Math.sin(rad) + oy * Math.cos(rad),
    rotation,
    scaleX,
    scaleY,
  };
}

export function spriteLocalFromWorld(
  world: SpriteWorldPose,
  boneWt: WorldTransform,
): Pick<SpriteSlot, "x" | "y" | "rotation" | "scaleX" | "scaleY"> {
  const scaleX = world.scaleX / (boneWt.scaleX || 1);
  const scaleY = world.scaleY / (boneWt.scaleY || 1);
  const rad = -degToRad(world.rotation);
  const dx = world.x - boneWt.x;
  const dy = world.y - boneWt.y;
  const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
  return {
    x: rx / (world.scaleX || 1),
    y: ry / (world.scaleY || 1),
    rotation: world.rotation - boneWt.rotation,
    scaleX,
    scaleY,
  };
}

export function bindSpritePose(
  slot: SpriteSlot,
  fromBone: WorldTransform,
  toBone: WorldTransform,
): SpriteSlot {
  const world = spriteWorldPose(slot, fromBone);
  return { ...slot, ...spriteLocalFromWorld(world, toBone) };
}

export function uprightSpriteOnBone(boneWt: WorldTransform): Pick<SpriteSlot, "x" | "y" | "rotation" | "scaleX" | "scaleY"> {
  return spriteLocalFromWorld({
    x: boneWt.x,
    y: boneWt.y,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, boneWt);
}

export function bindSpriteKey(
  key: SpriteTimelineKey,
  fromBone: WorldTransform,
  toBone: WorldTransform,
): SpriteTimelineKey {
  const world = spriteWorldPose(key.transform, fromBone);
  return { ...key, transform: { ...key.transform, ...spriteLocalFromWorld(world, toBone) } };
}
