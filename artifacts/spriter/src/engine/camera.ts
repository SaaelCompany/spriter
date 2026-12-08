import type {
  Animation,
  Camera,
  CameraKeyframe,
  CameraPose,
  CurveType,
  Project,
  Transform,
} from "../types";
import { applyCurve, clamp, lerp, lerpAngle } from "./math";
import { computeWorldTransforms, getSpriteWorld } from "./bones";

export const ASPECT_PRESETS: Record<string, { w: number; h: number; label: string }> = {
  "16:9": { w: 640, h: 360, label: "16:9" },
  "4:3": { w: 640, h: 480, label: "4:3" },
  "1:1": { w: 480, h: 480, label: "1:1" },
  "9:16": { w: 360, h: 640, label: "9:16 вертикаль" },
  "21:9": { w: 840, h: 360, label: "21:9" },
};

export function defaultCamera(): Camera {
  return {
    width: 640,
    height: 360,
    aspect: "16:9",
    x: 0,
    y: 40,
    rotation: 0,
    zoom: 1,
    trackTarget: null,
    trackSmoothing: 0.35,
    trackOffsetX: 0,
    trackOffsetY: 0,
  };
}

export function sampleCameraTrack(
  keys: CameraKeyframe[] | undefined,
  time: number,
  rest: Camera,
): CameraPose {
  const list = keys ?? [];
  if (!list.length) {
    return {
      x: rest.x,
      y: rest.y,
      rotation: rest.rotation,
      zoom: rest.zoom,
    };
  }
  const sorted = [...list].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) {
    return {
      x: sorted[0].x,
      y: sorted[0].y,
      rotation: sorted[0].rotation,
      zoom: sorted[0].zoom,
    };
  }
  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return {
      x: last.x,
      y: last.y,
      rotation: last.rotation,
      zoom: last.zoom,
    };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time || 1;
      const t = applyCurve((time - a.time) / span, a.curve);
      return {
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        rotation: lerpAngle(a.rotation, b.rotation, t),
        zoom: lerp(a.zoom, b.zoom, t),
      };
    }
  }
  return { x: rest.x, y: rest.y, rotation: rest.rotation, zoom: rest.zoom };
}

function targetWorldPos(
  project: Project,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
  target: NonNullable<Camera["trackTarget"]>,
): { x: number; y: number } | null {
  const world = computeWorldTransforms(
    project.bones,
    animation,
    time,
    useAnimation,
  );
  if (target.kind === "bone") {
    const w = world.get(target.id);
    if (!w) return null;
    return { x: (w.worldX + w.tipX) / 2, y: (w.worldY + w.tipY) / 2 };
  }
  const sprite = project.sprites.find((s) => s.id === target.id);
  if (!sprite) return null;
  const sw = getSpriteWorld(sprite, world, animation, time, useAnimation);
  return { x: sw.x, y: sw.y };
}

/**
 * Resolve final camera pose at time: keyframes + optional tracking.
 * When tracking, position blends toward target; rotation/zoom still from keys/rest.
 */
export function resolveCameraPose(
  project: Project,
  animation: Animation | null,
  time: number,
  useAnimation: boolean,
): CameraPose {
  const cam = project.camera;
  const keyed = useAnimation && animation
    ? sampleCameraTrack(animation.cameraTrack, time, cam)
    : { x: cam.x, y: cam.y, rotation: cam.rotation, zoom: cam.zoom };

  if (!cam.trackTarget) return keyed;

  const target = targetWorldPos(
    project,
    animation,
    time,
    useAnimation,
    cam.trackTarget,
  );
  if (!target) return keyed;

  const followX = target.x + cam.trackOffsetX;
  const followY = target.y + cam.trackOffsetY;
  const s = clamp(cam.trackSmoothing, 0, 1);
  // s=0 hard lock to target; s=1 keep keyed only; mid blends
  // User expectation for "следящая": mostly follow target. Use (1-s) weight on target.
  const w = 1 - s;
  return {
    x: lerp(keyed.x, followX, w),
    y: lerp(keyed.y, followY, w),
    rotation: keyed.rotation,
    zoom: keyed.zoom,
  };
}

export function upsertCameraKey(
  keys: CameraKeyframe[],
  key: CameraKeyframe,
  tolerance = 1,
): CameraKeyframe[] {
  const next = [...keys];
  const idx = next.findIndex((k) => Math.abs(k.time - key.time) <= tolerance);
  if (idx >= 0) next[idx] = { ...key, time: next[idx].time };
  else next.push(key);
  return next.sort((a, b) => a.time - b.time);
}

export function cameraKeyFromPose(
  time: number,
  pose: CameraPose,
  curve: CurveType = "easeInOut",
): CameraKeyframe {
  return {
    time,
    x: pose.x,
    y: pose.y,
    rotation: pose.rotation,
    zoom: pose.zoom,
    curve,
  };
}

/** Apply world→view transform for looking through the camera. */
export function applyCameraViewTransform(
  ctx: CanvasRenderingContext2D,
  pose: CameraPose,
) {
  ctx.scale(pose.zoom, pose.zoom);
  ctx.rotate((-pose.rotation * Math.PI) / 180);
  ctx.translate(-pose.x, -pose.y);
}

export function restPoseFromCamera(cam: Camera): Transform {
  return {
    x: cam.x,
    y: cam.y,
    rotation: cam.rotation,
    scaleX: cam.zoom,
    scaleY: cam.zoom,
  };
}
