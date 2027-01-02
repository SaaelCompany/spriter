import { CurveType, Bone, Animation, BoneTimelineKey } from "./types";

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

export function getInterpolatedBones(bones: Bone[], anim: Animation, frame: number): Bone[] {
  return bones.map(bone => {
    const timeline = anim.boneTimelines.find(t => t.boneId === bone.id);
    if (!timeline || timeline.keys.length === 0) return bone;

    const keys = timeline.keys;

    if (frame <= keys[0].time) return { ...bone, ...keys[0].transform };
    if (frame >= keys[keys.length - 1].time) return { ...bone, ...keys[keys.length - 1].transform };

    let prevKey: BoneTimelineKey | null = null;
    let nextKey: BoneTimelineKey | null = null;
    for (const key of keys) {
      if (key.time <= frame) prevKey = key;
      if (key.time > frame && !nextKey) nextKey = key;
    }

    if (!prevKey || !nextKey) return bone;
    if (prevKey.time === frame) return { ...bone, ...prevKey.transform };

    const t = (frame - prevKey.time) / (nextKey.time - prevKey.time);
    const interpolated = interpolateTransform(prevKey.transform, nextKey.transform, t, prevKey.curveType);
    return { ...bone, ...interpolated };
  });
}
