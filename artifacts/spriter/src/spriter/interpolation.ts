import {
  Animation,
  AnimEvent,
  Bone,
  BoneTimelineKey,
  CameraSettings,
  CameraTimelineKey,
  CameraTransform,
  CurveType,
  MouthShape,
  SpriteSlot,
  SpriteTimelineKey,
  SpriteTransform,
} from "./types";

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = (b - a) % 360;
  if (diff < -180) diff += 360;
  if (diff > 180) diff -= 360;
  return a + diff * t;
}

export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function cubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function applyCurve(t: number, curveType: CurveType): number {
  switch (curveType) {
    case "instant": return 0;
    case "linear": return t;
    case "quadratic": return smoothstep(t);
    case "cubic": return cubic(t);
    default: return t;
  }
}

export function interpolateTransform<T extends object>(
  prev: T, next: T, t: number, curveType: CurveType
): T {
  const curveT = applyCurve(t, curveType);
  if (curveType === "instant" || curveT === 0) return { ...prev };
  if (curveT >= 1) return { ...next };

  const result = { ...prev };
  for (const key of Object.keys(prev) as (keyof T)[]) {
    const pv = prev[key];
    const nv = next[key];
    if (typeof pv === "number" && typeof nv === "number") {
      (result as Record<string, unknown>)[String(key)] =
        key === "rotation" ? lerpAngle(pv, nv, curveT) : lerp(pv, nv, curveT);
    }
  }
  return result;
}

function sampleKeyedTransform<K extends { time: number; curveType: CurveType; transform: T }, T extends object>(
  keys: K[],
  frame: number,
  fallback: T,
): T {
  if (!keys.length) return fallback;
  if (frame <= keys[0].time) return { ...keys[0].transform };
  if (frame >= keys[keys.length - 1].time) return { ...keys[keys.length - 1].transform };

  let prevKey: K | null = null;
  let nextKey: K | null = null;
  for (const key of keys) {
    if (key.time <= frame) prevKey = key;
    if (key.time > frame && !nextKey) nextKey = key;
  }
  if (!prevKey || !nextKey) return fallback;
  if (prevKey.time === frame) return { ...prevKey.transform };
  const t = (frame - prevKey.time) / (nextKey.time - prevKey.time);
  return interpolateTransform(prevKey.transform, nextKey.transform, t, prevKey.curveType);
}

export function getInterpolatedBones(bones: Bone[], anim: Animation, frame: number): Bone[] {
  return bones.map(bone => {
    const timeline = anim.boneTimelines.find(t => t.boneId === bone.id);
    if (!timeline || timeline.keys.length === 0) return bone;
    const sampled = sampleKeyedTransform(timeline.keys as BoneTimelineKey[], frame, {
      x: bone.x, y: bone.y, rotation: bone.rotation, scaleX: bone.scaleX, scaleY: bone.scaleY, alpha: bone.alpha, length: bone.length,
    });
    return { ...bone, ...sampled };
  });
}

export function spriteTransformOf(slot: SpriteSlot): SpriteTransform {
  return {
    x: slot.x, y: slot.y, rotation: slot.rotation, scaleX: slot.scaleX, scaleY: slot.scaleY,
    alpha: slot.alpha, pivotX: slot.pivotX, pivotY: slot.pivotY, zIndex: slot.zIndex,
  };
}

export function getInterpolatedSprites(slots: SpriteSlot[], anim: Animation | null, frame: number): SpriteSlot[] {
  if (!anim) return slots;
  return slots.map(slot => {
    const timeline = anim.spriteTimelines.find(t => t.slotId === slot.id);
    if (!timeline || timeline.keys.length === 0) return slot;
    const sampled = sampleKeyedTransform(timeline.keys as SpriteTimelineKey[], frame, spriteTransformOf(slot));
    return { ...slot, ...sampled, zIndex: Math.round(sampled.zIndex) };
  });
}

export function cameraTransformOf(camera: CameraSettings | CameraTransform): CameraTransform {
  return {
    x: camera.x, y: camera.y, width: camera.width, height: camera.height, rotation: camera.rotation,
  };
}

export function getInterpolatedCamera(camera: CameraSettings, anim: Animation | null, frame: number): CameraSettings {
  const keys = anim?.cameraKeys ?? [];
  if (!keys.length) return camera;
  const sampled = sampleKeyedTransform(keys as CameraTimelineKey[], frame, cameraTransformOf(camera));
  return { ...camera, ...sampled };
}

export function getMouthAtFrame(events: AnimEvent[] | undefined, frame: number): MouthShape | null {
  if (!events?.length) return null;
  let current: MouthShape | null = null;
  for (const event of [...events].sort((a, b) => a.time - b.time)) {
    if (event.time <= frame + 0.001) current = event.mouth;
    else break;
  }
  return current;
}
