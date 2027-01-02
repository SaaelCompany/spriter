import {
  Animation,
  AudioClip,
  CameraSettings,
  MouthImages,
  OnionSkinSettings,
  ProjectState,
  Scene,
} from "./types";

export const defaultBackground = {
  type: "color" as const,
  color: "#1a1a2e",
  color2: "#0a0a1a",
  gradientAngle: 180,
  image: null,
};

export const defaultCamera: CameraSettings = {
  x: 0, y: -100, width: 400, height: 300, rotation: 0, visible: true,
};

export const defaultOnionSkin: OnionSkinSettings = {
  enabled: false, before: 2, after: 2, step: 2, opacity: 0.4,
};

export const defaultMouthImages: MouthImages = {
  closed: null, mid: null, open: null,
};

export function emptyAnimationFields(): Pick<Animation, "spriteTimelines" | "cameraKeys" | "audioClips" | "events"> {
  return { spriteTimelines: [], cameraKeys: [], audioClips: [], events: [] };
}

function normalizeClip(clip: Partial<AudioClip> | undefined, fallbackName: string): AudioClip {
  return {
    id: clip?.id || `clip-${Math.random().toString(36).slice(2, 8)}`,
    assetId: clip?.assetId || "",
    name: clip?.name || fallbackName,
    start: clip?.start ?? 0,
    duration: clip?.duration ?? 0,
    volume: clip?.volume ?? 1,
    offset: clip?.offset ?? 0,
  };
}

export function normalizeAnimation(anim: Partial<Animation> & { id: string; name?: string }): Animation {
  return {
    id: anim.id,
    name: anim.name || "animation",
    length: Math.max(1, anim.length ?? 30),
    fps: Math.max(1, anim.fps ?? 12),
    loop: anim.loop ?? true,
    boneTimelines: Array.isArray(anim.boneTimelines) ? anim.boneTimelines : [],
    spriteTimelines: Array.isArray(anim.spriteTimelines) ? anim.spriteTimelines : [],
    cameraKeys: Array.isArray(anim.cameraKeys) ? anim.cameraKeys : [],
    audioClips: Array.isArray(anim.audioClips) ? anim.audioClips.map((clip, i) => normalizeClip(clip, `audio_${i}`)) : [],
    events: Array.isArray(anim.events) ? anim.events : [],
  };
}

export function sceneLength(scene: Scene): number {
  const end = scene.clips.reduce((max, clip) => Math.max(max, clip.start + Math.max(1, clip.duration)), 0);
  return Math.max(scene.length || 1, end, 1);
}

export function normalizeScene(scene: Partial<Scene> & { id: string }): Scene {
  const clips = Array.isArray(scene.clips) ? scene.clips.map(clip => ({
    id: clip.id || `sclip-${Math.random().toString(36).slice(2, 8)}`,
    animationId: clip.animationId || "",
    start: Math.max(0, clip.start ?? 0),
    duration: Math.max(1, clip.duration ?? 1),
  })) : [];
  const next: Scene = {
    id: scene.id,
    name: scene.name || "scene",
    fps: Math.max(1, scene.fps ?? 12),
    length: Math.max(1, scene.length ?? 48),
    clips,
    audioClips: Array.isArray(scene.audioClips) ? scene.audioClips.map((clip, i) => normalizeClip(clip, `scene_audio_${i}`)) : [],
  };
  next.length = sceneLength(next);
  return next;
}

export function normalizeProject(raw: Partial<ProjectState> | ProjectState): ProjectState {
  const payload = raw ?? {};
  const entity = payload.entity;
  const animations = (entity?.animations?.length ? entity.animations : []).map(anim => normalizeAnimation(anim));
  const scenes = Array.isArray(payload.scenes) ? payload.scenes.map(scene => normalizeScene(scene)) : [];
  const activeAnimationId = animations.some(a => a.id === payload.activeAnimationId)
    ? payload.activeAnimationId!
    : (animations[0]?.id ?? "");
  const activeSceneId = scenes.some(s => s.id === payload.activeSceneId)
    ? payload.activeSceneId!
    : (scenes[0]?.id ?? null);

  return {
    entity: {
      id: entity?.id || "entity-1",
      name: entity?.name || "Character",
      bones: Array.isArray(entity?.bones) ? entity.bones : [],
      spriteSlots: Array.isArray(entity?.spriteSlots) ? entity.spriteSlots : [],
      animations: animations.length ? animations : [],
    },
    activeAnimationId,
    currentFrame: Math.max(0, payload.currentFrame ?? 0),
    isPlaying: false,
    selectedBoneId: payload.selectedBoneId ?? null,
    selectedSlotId: payload.selectedSlotId ?? null,
    selectedCamera: payload.selectedCamera ?? false,
    selectedKey: payload.selectedKey ?? null,
    tool: payload.tool ?? "select",
    zoom: payload.zoom ?? 1,
    panX: payload.panX ?? 0,
    panY: payload.panY ?? 0,
    showGrid: payload.showGrid ?? true,
    snap: payload.snap ?? false,
    autoKey: payload.autoKey ?? true,
    showBones: payload.showBones ?? true,
    onionSkin: { ...defaultOnionSkin, ...(payload.onionSkin ?? {}) },
    background: { ...defaultBackground, ...(payload.background ?? {}) },
    camera: { ...defaultCamera, ...(payload.camera ?? {}) },
    showExportModal: false,
    playMode: payload.playMode === "scene" ? "scene" : "animation",
    activeSceneId,
    scenes,
    audioAssets: Array.isArray(payload.audioAssets) ? payload.audioAssets : [],
    mouthSlotId: payload.mouthSlotId ?? null,
    mouthImages: { ...defaultMouthImages, ...(payload.mouthImages ?? {}) },
  };
}
