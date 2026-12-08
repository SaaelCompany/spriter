import type {
  Animation,
  AudioClip,
  BoneKeyframe,
  CameraKeyframe,
  Composition,
  Project,
  SpriteKeyframe,
  TimelineEvent,
} from "../types";
import { uid } from "./math";

export type ClipWindow = {
  clipId: string;
  animation: Animation;
  start: number;
  end: number;
  index: number;
};

export function getActiveComposition(project: Project): Composition {
  return (
    project.compositions.find((c) => c.id === project.activeCompositionId) ??
    project.compositions[0]
  );
}

export function compositionDuration(
  project: Project,
  composition: Composition,
): number {
  let total = 0;
  for (const clip of composition.clips) {
    const anim = project.animations.find((a) => a.id === clip.animationId);
    total += anim?.duration ?? 0;
  }
  return Math.max(100, total);
}

export function buildClipWindows(
  project: Project,
  composition: Composition,
): ClipWindow[] {
  const windows: ClipWindow[] = [];
  let cursor = 0;
  composition.clips.forEach((clip, index) => {
    const animation = project.animations.find((a) => a.id === clip.animationId);
    if (!animation) return;
    const start = cursor;
    const end = cursor + animation.duration;
    windows.push({ clipId: clip.id, animation, start, end, index });
    cursor = end;
  });
  return windows;
}

export function resolveCompositionTime(
  project: Project,
  composition: Composition,
  time: number,
): { animation: Animation; localTime: number; clipIndex: number } | null {
  const windows = buildClipWindows(project, composition);
  if (!windows.length) return null;
  const duration = windows[windows.length - 1].end;
  let t = time;
  if (composition.loop && duration > 0) {
    t = ((t % duration) + duration) % duration;
  } else {
    t = Math.max(0, Math.min(duration, t));
  }
  for (const w of windows) {
    if (t >= w.start && t < w.end) {
      return {
        animation: w.animation,
        localTime: t - w.start,
        clipIndex: w.index,
      };
    }
  }
  const last = windows[windows.length - 1];
  return {
    animation: last.animation,
    localTime: last.animation.duration,
    clipIndex: last.index,
  };
}

/** Merge sequential clips into one baked animation. */
export function bakeComposition(
  project: Project,
  composition: Composition,
  name?: string,
): Animation {
  const windows = buildClipWindows(project, composition);
  const duration = compositionDuration(project, composition);
  const boneTracks: Record<string, BoneKeyframe[]> = {};
  const spriteTracks: Record<string, SpriteKeyframe[]> = {};
  const cameraTrack: CameraKeyframe[] = [];
  const audioClips: AudioClip[] = [];
  const events: TimelineEvent[] = [];

  for (const clip of composition.audioClips ?? []) {
    audioClips.push({ ...clip, id: uid("aclip") });
  }

  for (const w of windows) {
    for (const [boneId, keys] of Object.entries(w.animation.boneTracks)) {
      const shifted = keys.map((k) => ({ ...k, time: k.time + w.start }));
      boneTracks[boneId] = [...(boneTracks[boneId] ?? []), ...shifted];
    }
    for (const [spriteId, keys] of Object.entries(w.animation.spriteTracks)) {
      const shifted = keys.map((k) => ({ ...k, time: k.time + w.start }));
      spriteTracks[spriteId] = [...(spriteTracks[spriteId] ?? []), ...shifted];
    }
    for (const k of w.animation.cameraTrack ?? []) {
      cameraTrack.push({ ...k, time: k.time + w.start });
    }
    for (const a of w.animation.audioClips ?? []) {
      audioClips.push({
        ...a,
        id: uid("aclip"),
        startTime: a.startTime + w.start,
      });
    }
    for (const e of w.animation.events ?? []) {
      events.push({ ...e, id: uid("evt"), time: e.time + w.start });
    }
  }

  for (const id of Object.keys(boneTracks)) {
    boneTracks[id].sort((a, b) => a.time - b.time);
  }
  for (const id of Object.keys(spriteTracks)) {
    spriteTracks[id].sort((a, b) => a.time - b.time);
  }
  cameraTrack.sort((a, b) => a.time - b.time);
  events.sort((a, b) => a.time - b.time);

  const fps = windows[0]?.animation.fps ?? 24;
  return {
    id: uid("anim"),
    name: name ?? `${composition.name} (сборка)`,
    duration,
    fps,
    loop: composition.loop,
    boneTracks,
    spriteTracks,
    cameraTrack,
    audioClips,
    events,
  };
}
