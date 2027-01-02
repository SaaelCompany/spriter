import { ProjectState, ResolvedView, Scene, SceneClip } from "./types";
import {
  getInterpolatedBones,
  getInterpolatedCamera,
  getInterpolatedSprites,
  getMouthAtFrame,
} from "./interpolation";
import { sceneLength } from "./normalize";

export function activeScene(state: ProjectState): Scene | null {
  if (!state.activeSceneId) return null;
  return state.scenes.find(scene => scene.id === state.activeSceneId) ?? null;
}

export function clipAtFrame(scene: Scene, frame: number): SceneClip | null {
  const clips = [...scene.clips].sort((a, b) => a.start - b.start);
  for (let i = clips.length - 1; i >= 0; i--) {
    const clip = clips[i];
    if (frame >= clip.start && frame < clip.start + clip.duration) return clip;
  }
  return clips.find(clip => frame >= clip.start) ?? clips[0] ?? null;
}

export function resolveView(state: ProjectState): ResolvedView {
  const fallbackAnim = state.entity.animations.find(a => a.id === state.activeAnimationId) ?? state.entity.animations[0] ?? null;
  let anim = fallbackAnim;
  let frame = state.currentFrame;
  let fps = fallbackAnim?.fps ?? 12;
  let length = fallbackAnim?.length ?? 1;
  let loop = fallbackAnim?.loop ?? false;

  if (state.playMode === "scene") {
    const scene = activeScene(state);
    if (scene) {
      fps = scene.fps;
      length = sceneLength(scene);
      loop = false;
      const clip = clipAtFrame(scene, frame);
      if (clip) {
        anim = state.entity.animations.find(a => a.id === clip.animationId) ?? fallbackAnim;
        frame = Math.max(0, state.currentFrame - clip.start);
      }
    }
  }

  const bones = anim
    ? getInterpolatedBones(state.entity.bones, anim, frame)
    : state.entity.bones;
  const slots = getInterpolatedSprites(state.entity.spriteSlots, anim, frame);
  const camera = getInterpolatedCamera(state.camera, anim, frame);
  const mouth = getMouthAtFrame(anim?.events, frame);

  return { anim, frame, fps, length, loop, camera, bones, slots, mouth };
}

export function playbackBounds(state: ProjectState): { fps: number; length: number; loop: boolean } {
  const view = resolveView({ ...state, currentFrame: 0 });
  return { fps: view.fps, length: view.length, loop: state.playMode === "scene" ? false : view.loop };
}
