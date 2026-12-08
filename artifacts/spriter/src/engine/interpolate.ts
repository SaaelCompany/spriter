import type { BoneKeyframe, SpriteKeyframe, Transform } from "../types";
import { applyCurve, cloneTransform, identityTransform, lerpTransform } from "./math";

function sampleTrack<T extends Transform & { time: number; curve: import("../types").CurveType }>(
  keys: T[],
  time: number,
  fallback: Transform,
): Transform {
  if (!keys.length) return cloneTransform(fallback);
  const sorted = [...keys].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return cloneTransform(sorted[0]);
  const last = sorted[sorted.length - 1];
  if (time >= last.time) return cloneTransform(last);

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time || 1;
      const raw = (time - a.time) / span;
      const t = applyCurve(raw, a.curve);
      return lerpTransform(a, b, t);
    }
  }
  return cloneTransform(last);
}

export function sampleBoneTrack(
  keys: BoneKeyframe[] | undefined,
  time: number,
  rest: Transform,
): Transform {
  return sampleTrack(keys ?? [], time, rest);
}

export function sampleSpriteTrack(
  keys: SpriteKeyframe[] | undefined,
  time: number,
  local: Transform,
): { transform: Transform; visible: boolean } {
  const list = keys ?? [];
  if (!list.length) {
    return { transform: cloneTransform(local), visible: true };
  }
  const sorted = [...list].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) {
    return { transform: cloneTransform(sorted[0]), visible: sorted[0].visible };
  }
  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return { transform: cloneTransform(last), visible: last.visible };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time || 1;
      const raw = (time - a.time) / span;
      const t = applyCurve(raw, a.curve);
      return {
        transform: lerpTransform(a, b, t),
        visible: a.visible,
      };
    }
  }
  return { transform: identityTransform(), visible: true };
}

export function upsertKey<T extends { time: number }>(
  keys: T[],
  key: T,
  tolerance = 1,
): T[] {
  const next = [...keys];
  const idx = next.findIndex((k) => Math.abs(k.time - key.time) <= tolerance);
  if (idx >= 0) next[idx] = { ...key, time: next[idx].time };
  else next.push(key);
  return next.sort((a, b) => a.time - b.time);
}

export function removeKeyAtTime<T extends { time: number }>(
  keys: T[],
  time: number,
  tolerance = 1,
): T[] {
  return keys.filter((k) => Math.abs(k.time - time) > tolerance);
}
