import {
  ProjectState, Bone, SpriteSlot, Animation, BoneTimelineKey, SpriteTimelineKey, CameraTimelineKey,
  BackgroundSettings, CameraSettings, OnionSkinSettings, AudioAsset, AudioClip, AnimEvent, Scene,
  SceneClip, SelectedKey, CurveType, MouthImages, MouthShape, CameraTransform,
} from "./types";
import {
  defaultBackground, defaultCamera, defaultOnionSkin, defaultMouthImages,
  emptyAnimationFields, normalizeAnimation, normalizeProject, normalizeScene, sceneLength,
} from "./normalize";
import { cameraTransformOf, getInterpolatedBones, getInterpolatedCamera, getInterpolatedSprites, spriteTransformOf } from "./interpolation";
import { computeWorldTransforms } from "./transforms";
import { clipAtFrame, resolveView } from "./resolve";
import { IDENTITY_WT, bindSpriteKey, bindSpritePose, uprightSpriteOnBone } from "./spriteBind";
import { WorldTransform } from "./types";

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_BONE_COLORS = ["#8888ff", "#ff88aa", "#88ffaa", "#ffaa44", "#44aaff", "#ffff44", "#ff44ff"];
function getBoneColor(idx: number) { return DEFAULT_BONE_COLORS[idx % DEFAULT_BONE_COLORS.length]; }

export const initialProjectState: ProjectState = normalizeProject({
  entity: {
    id: "entity-1",
    name: "Character",
    bones: [
      { id: "root",  name: "root",  parentId: null,   x: 0,  y: 0,   rotation: -90, scaleX: 1, scaleY: 1, length: 50, alpha: 1, color: "#8888ff" },
      { id: "torso", name: "torso", parentId: "root", x: 50, y: 0,   rotation: 0,   scaleX: 1, scaleY: 1, length: 60, alpha: 1, color: "#88ffaa" },
      { id: "head",  name: "head",  parentId: "torso",x: 60, y: 0,   rotation: 0,   scaleX: 1, scaleY: 1, length: 36, alpha: 1, color: "#ffaa44" },
      { id: "arm_l", name: "arm_l", parentId: "torso",x: 42, y: -22, rotation: -130, scaleX: 1, scaleY: 1, length: 45, alpha: 1, color: "#ff88aa" },
      { id: "arm_r", name: "arm_r", parentId: "torso",x: 42, y: 22,  rotation: 130, scaleX: 1, scaleY: 1, length: 45, alpha: 1, color: "#44aaff" },
      { id: "leg_l", name: "leg_l", parentId: "root", x: 0,  y: -16, rotation: 168, scaleX: 1, scaleY: 1, length: 55, alpha: 1, color: "#ffff44" },
      { id: "leg_r", name: "leg_r", parentId: "root", x: 0,  y: 16,  rotation: 192, scaleX: 1, scaleY: 1, length: 55, alpha: 1, color: "#ff44ff" },
    ],
    spriteSlots: [],
    animations: [
      normalizeAnimation({
        id: "anim-1", name: "idle", length: 48, fps: 12, loop: true,
        boneTimelines: [
          { boneId: "arm_l", keys: [
            { time: 0,  curveType: "linear", transform: { x: 42, y: -22, rotation: -130, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
            { time: 24, curveType: "linear", transform: { x: 42, y: -22, rotation: -112, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
            { time: 48, curveType: "linear", transform: { x: 42, y: -22, rotation: -130, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
          ]},
          { boneId: "arm_r", keys: [
            { time: 0,  curveType: "linear", transform: { x: 42, y: 22, rotation: 130, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
            { time: 24, curveType: "linear", transform: { x: 42, y: 22, rotation: 112, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
            { time: 48, curveType: "linear", transform: { x: 42, y: 22, rotation: 130, scaleX: 1, scaleY: 1, alpha: 1, length: 45 } },
          ]},
          { boneId: "leg_l", keys: [
            { time: 0,  curveType: "linear", transform: { x: 0, y: -16, rotation: 168, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
            { time: 24, curveType: "linear", transform: { x: 0, y: -16, rotation: 176, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
            { time: 48, curveType: "linear", transform: { x: 0, y: -16, rotation: 168, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
          ]},
          { boneId: "leg_r", keys: [
            { time: 0,  curveType: "linear", transform: { x: 0, y: 16, rotation: 192, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
            { time: 24, curveType: "linear", transform: { x: 0, y: 16, rotation: 184, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
            { time: 48, curveType: "linear", transform: { x: 0, y: 16, rotation: 192, scaleX: 1, scaleY: 1, alpha: 1, length: 55 } },
          ]},
        ],
        ...emptyAnimationFields(),
      }),
    ],
  },
  activeAnimationId: "anim-1",
  currentFrame: 0,
  selectedBoneId: "root",
  autoKey: true,
  onionSkin: defaultOnionSkin,
  background: defaultBackground,
  camera: defaultCamera,
});

export type Action =
  | { type: "SET_STATE"; payload: ProjectState }
  | { type: "LOAD_PROJECT"; payload: ProjectState }
  | { type: "SET_PLAYING"; payload: boolean }
  | { type: "SET_FRAME"; payload: number }
  | { type: "SELECT_BONE"; payload: string | null }
  | { type: "SELECT_SLOT"; payload: string | null }
  | { type: "SELECT_CAMERA"; payload: boolean }
  | { type: "SELECT_KEY"; payload: SelectedKey | null }
  | { type: "SET_TOOL"; payload: ProjectState["tool"] }
  | { type: "UPDATE_VIEWPORT"; payload: { zoom?: number; panX?: number; panY?: number } }
  | { type: "TOGGLE_GRID" }
  | { type: "TOGGLE_SNAP" }
  | { type: "TOGGLE_AUTO_KEY" }
  | { type: "TOGGLE_BONES" }
  | { type: "TOGGLE_ONION_SKIN" }
  | { type: "UPDATE_ONION_SKIN"; payload: Partial<OnionSkinSettings> }
  | { type: "ADD_BONE"; payload: { parentId: string | null; x: number; y: number } }
  | { type: "DELETE_BONE"; payload: string }
  | { type: "UPDATE_BONE"; payload: { id: string } & Partial<Bone> }
  | { type: "RENAME_BONE"; payload: { id: string; name: string } }
  | { type: "REPARENT_BONE"; payload: { id: string; parentId: string | null } }
  | { type: "ADD_SLOT"; payload: { boneId: string | null; name?: string; image?: string | null; x?: number; y?: number; rotation?: number; scaleX?: number; scaleY?: number } }
  | { type: "DELETE_SLOT"; payload: string }
  | { type: "UPDATE_SLOT"; payload: { id: string } & Partial<SpriteSlot> }
  | { type: "REORDER_SLOTS"; payload: string[] }
  | { type: "SET_ACTIVE_ANIMATION"; payload: string }
  | { type: "ADD_ANIMATION" }
  | { type: "DELETE_ANIMATION"; payload: string }
  | { type: "UPDATE_ANIMATION"; payload: { id: string; name?: string; length?: number; fps?: number; loop?: boolean } }
  | { type: "ADD_KEYFRAME"; payload: { boneId: string; frame: number; transform: BoneTimelineKey["transform"] } }
  | { type: "DELETE_KEYFRAME"; payload: { boneId: string; time: number } }
  | { type: "UPDATE_KEYFRAME_CURVE"; payload: { boneId: string; time: number; curveType: BoneTimelineKey["curveType"] } }
  | { type: "UPDATE_KEYFRAME_TRANSFORM"; payload: { boneId: string; time: number; transform: Partial<BoneTimelineKey["transform"]> } }
  | { type: "ADD_SPRITE_KEYFRAME"; payload: { slotId: string; frame: number; transform: SpriteTimelineKey["transform"] } }
  | { type: "DELETE_SPRITE_KEYFRAME"; payload: { slotId: string; time: number } }
  | { type: "ADD_CAMERA_KEY"; payload: { frame: number; transform: CameraTransform } }
  | { type: "DELETE_CAMERA_KEY"; payload: { time: number } }
  | { type: "MOVE_KEY"; payload: { kind: SelectedKey["kind"]; id: string; from: number; to: number } }
  | { type: "UPDATE_KEY_CURVE"; payload: { kind: SelectedKey["kind"]; id: string; time: number; curveType: CurveType } }
  | { type: "PASTE_KEYS"; payload: { frame: number; bones: { boneId: string; key: BoneTimelineKey }[]; sprites: { slotId: string; key: SpriteTimelineKey }[]; camera: CameraTimelineKey | null; events: AnimEvent[] } }
  | { type: "UPDATE_BACKGROUND"; payload: Partial<BackgroundSettings> }
  | { type: "UPDATE_CAMERA"; payload: Partial<CameraSettings> }
  | { type: "TOGGLE_CAMERA_VISIBLE" }
  | { type: "SHOW_EXPORT_MODAL"; payload: boolean }
  | { type: "SET_PLAY_MODE"; payload: ProjectState["playMode"] }
  | { type: "ADD_SCENE" }
  | { type: "DELETE_SCENE"; payload: string }
  | { type: "SET_ACTIVE_SCENE"; payload: string }
  | { type: "UPDATE_SCENE"; payload: { id: string; name?: string; fps?: number; length?: number } }
  | { type: "ADD_SCENE_CLIP"; payload: { sceneId: string; animationId: string } }
  | { type: "UPDATE_SCENE_CLIP"; payload: { sceneId: string; clipId: string } & Partial<SceneClip> }
  | { type: "DELETE_SCENE_CLIP"; payload: { sceneId: string; clipId: string } }
  | { type: "ADD_AUDIO_ASSET"; payload: AudioAsset }
  | { type: "DELETE_AUDIO_ASSET"; payload: string }
  | { type: "ADD_AUDIO_CLIP"; payload: { target: "animation" | "scene"; clip: Omit<AudioClip, "id"> & { id?: string } } }
  | { type: "UPDATE_AUDIO_CLIP"; payload: { target: "animation" | "scene"; id: string } & Partial<AudioClip> }
  | { type: "DELETE_AUDIO_CLIP"; payload: { target: "animation" | "scene"; id: string } }
  | { type: "ADD_EVENT"; payload: { time: number; mouth: MouthShape } }
  | { type: "DELETE_EVENT"; payload: string }
  | { type: "UPDATE_MOUTH"; payload: { mouthSlotId?: string | null; mouthImages?: Partial<MouthImages> } };

function updateActiveAnimation(state: ProjectState, updater: (anim: Animation) => Animation): ProjectState {
  return {
    ...state,
    entity: {
      ...state.entity,
      animations: state.entity.animations.map(a =>
        a.id === state.activeAnimationId ? updater(normalizeAnimation(a)) : a
      ),
    },
  };
}

function upsertKey<T extends { time: number }>(keys: T[], key: T): T[] {
  return [...keys.filter(item => item.time !== key.time), key].sort((a, b) => a.time - b.time);
}

function isDescendant(bones: Bone[], ancestorId: string, maybeChildId: string): boolean {
  let current = bones.find(b => b.id === maybeChildId);
  while (current?.parentId) {
    if (current.parentId === ancestorId) return true;
    current = bones.find(b => b.id === current!.parentId);
  }
  return false;
}

function convertLocalPose(bone: Bone, bones: Bone[], nextParentId: string | null): Pick<Bone, "x" | "y" | "rotation" | "scaleX" | "scaleY"> {
  const wts = computeWorldTransforms(bones);
  const self = wts[bone.id];
  if (!self) return bone;
  const nextParent = nextParentId ? wts[nextParentId] ?? null : null;
  if (!nextParent) {
    return { x: self.x, y: self.y, rotation: self.rotation, scaleX: self.scaleX, scaleY: self.scaleY };
  }
  const dx = self.x - nextParent.x;
  const dy = self.y - nextParent.y;
  const rad = -nextParent.rotation * Math.PI / 180;
  return {
    x: (dx * Math.cos(rad) - dy * Math.sin(rad)) / (nextParent.scaleX || 1),
    y: (dx * Math.sin(rad) + dy * Math.cos(rad)) / (nextParent.scaleY || 1),
    rotation: self.rotation - nextParent.rotation,
    scaleX: self.scaleX / (nextParent.scaleX || 1),
    scaleY: self.scaleY / (nextParent.scaleY || 1),
  };
}

function convertKeys(state: ProjectState, boneId: string, nextParentId: string | null): ProjectState["entity"]["animations"] {
  const bone = state.entity.bones.find(b => b.id === boneId);
  if (!bone) return state.entity.animations;
  return state.entity.animations.map(anim => {
    const timeline = anim.boneTimelines.find(t => t.boneId === boneId);
    if (!timeline) return anim;
    const converted = timeline.keys.map(key => {
      const posed = state.entity.bones.map(b => b.id === boneId ? { ...b, ...key.transform } : b);
      const local = convertLocalPose({ ...bone, ...key.transform }, posed, nextParentId);
      return { ...key, transform: { ...key.transform, ...local } };
    });
    return {
      ...anim,
      boneTimelines: anim.boneTimelines.map(t => t.boneId === boneId ? { ...t, keys: converted } : t),
    };
  });
}

function activeScene(state: ProjectState): Scene | null {
  return state.scenes.find(scene => scene.id === state.activeSceneId) ?? null;
}

function updateScene(state: ProjectState, sceneId: string, updater: (scene: Scene) => Scene): ProjectState {
  return {
    ...state,
    scenes: state.scenes.map(scene => scene.id === sceneId ? normalizeScene(updater(normalizeScene(scene))) : scene),
  };
}

function cameraKeyFromState(state: ProjectState, patch: Partial<CameraSettings> = {}): CameraTransform {
  return cameraTransformOf({ ...state.camera, ...patch });
}

function boneWorldAt(state: ProjectState, boneId: string | null, frame: number, anim: Animation | null): WorldTransform {
  if (!boneId) return IDENTITY_WT;
  const bones = anim ? getInterpolatedBones(state.entity.bones, anim, frame) : state.entity.bones;
  return computeWorldTransforms(bones)[boneId] ?? IDENTITY_WT;
}

function rebindSlot(state: ProjectState, slot: SpriteSlot, nextBoneId: string | null): { slot: SpriteSlot; animations: Animation[] } {
  if (slot.boneId === nextBoneId) return { slot, animations: state.entity.animations };
  const view = resolveView(state);
  const displayed = getInterpolatedSprites(state.entity.spriteSlots, view.anim, view.frame).find(item => item.id === slot.id) ?? slot;
  const fromBone = boneWorldAt(state, slot.boneId, view.frame, view.anim);
  const toBone = boneWorldAt(state, nextBoneId, view.frame, view.anim);
  const rebound = { ...bindSpritePose(displayed, fromBone, toBone), boneId: nextBoneId, name: slot.name, image: slot.image, id: slot.id };

  const animations = state.entity.animations.map(anim => {
    const timeline = (anim.spriteTimelines ?? []).find(item => item.slotId === slot.id);
    if (!timeline) return anim;
    return {
      ...anim,
      spriteTimelines: anim.spriteTimelines.map(item => item.slotId !== slot.id ? item : {
        ...item,
        keys: item.keys.map(key => bindSpriteKey(
          key,
          boneWorldAt(state, slot.boneId, key.time, anim),
          boneWorldAt(state, nextBoneId, key.time, anim),
        )),
      }),
    };
  });

  return { slot: rebound, animations };
}

export function reducer(state: ProjectState, action: Action): ProjectState {
  switch (action.type) {
    case "SET_STATE":
    case "LOAD_PROJECT": {
      const next = normalizeProject(action.payload);
      if (!next.entity.animations.length) {
        return { ...initialProjectState, zoom: next.zoom, panX: next.panX, panY: next.panY };
      }
      return next;
    }

    case "SET_PLAYING":       return { ...state, isPlaying: action.payload };
    case "SET_FRAME": {
      const currentFrame = Math.max(0, action.payload);
      if (state.playMode === "scene") {
        const scene = activeScene(state);
        const clip = scene ? clipAtFrame(scene, currentFrame) : null;
        return { ...state, currentFrame, activeAnimationId: clip?.animationId || state.activeAnimationId };
      }
      return { ...state, currentFrame };
    }
    case "SELECT_BONE":       return { ...state, selectedBoneId: action.payload, selectedSlotId: null, selectedCamera: false };
    case "SELECT_SLOT":       return { ...state, selectedSlotId: action.payload, selectedBoneId: null, selectedCamera: false };
    case "SELECT_CAMERA":     return { ...state, selectedCamera: action.payload, selectedBoneId: action.payload ? null : state.selectedBoneId, selectedSlotId: action.payload ? null : state.selectedSlotId };
    case "SELECT_KEY":        return { ...state, selectedKey: action.payload };
    case "SET_TOOL":          return { ...state, tool: action.payload };
    case "UPDATE_VIEWPORT":   return { ...state, ...action.payload };
    case "TOGGLE_GRID":        return { ...state, showGrid: !state.showGrid };
    case "TOGGLE_SNAP":        return { ...state, snap: !state.snap };
    case "TOGGLE_AUTO_KEY":    return { ...state, autoKey: !state.autoKey };
    case "TOGGLE_BONES":       return { ...state, showBones: !state.showBones };
    case "TOGGLE_ONION_SKIN":  return { ...state, onionSkin: { ...state.onionSkin, enabled: !state.onionSkin.enabled } };
    case "UPDATE_ONION_SKIN":  return { ...state, onionSkin: { ...state.onionSkin, ...action.payload } };
    case "SHOW_EXPORT_MODAL": return { ...state, showExportModal: action.payload };
    case "UPDATE_BACKGROUND": return { ...state, background: { ...state.background, ...action.payload } };
    case "TOGGLE_CAMERA_VISIBLE": return { ...state, camera: { ...state.camera, visible: !state.camera.visible } };

    case "UPDATE_CAMERA": {
      const view = resolveView(state);
      const displayed = getInterpolatedCamera(state.camera, view.anim, view.frame);
      const camera = { ...displayed, visible: state.camera.visible, ...action.payload };
      const transformTouched = ["x", "y", "width", "height", "rotation"].some(key => key in action.payload);
      const shouldKey = transformTouched && (state.autoKey || (view.anim?.cameraKeys?.length ?? 0) > 0);
      const next = { ...state, camera };
      if (!shouldKey) return next;
      return updateActiveAnimation({ ...next, activeAnimationId: view.anim?.id ?? state.activeAnimationId }, current => ({
        ...current,
        cameraKeys: upsertKey(current.cameraKeys, {
          time: Math.round(view.frame),
          curveType: "linear",
          transform: cameraTransformOf(camera),
        }),
      }));
    }

    case "ADD_BONE": {
      const id = generateId("bone");
      const newBone: Bone = {
        id, name: `bone_${state.entity.bones.length}`,
        parentId: action.payload.parentId,
        x: action.payload.x, y: action.payload.y,
        rotation: 0, scaleX: 1, scaleY: 1, length: 50, alpha: 1,
        color: getBoneColor(state.entity.bones.length),
      };
      return { ...state, selectedBoneId: id, selectedSlotId: null, selectedCamera: false, entity: { ...state.entity, bones: [...state.entity.bones, newBone] } };
    }

    case "DELETE_BONE": {
      const toDelete = new Set<string>([action.payload]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const b of state.entity.bones) {
          if (b.parentId && toDelete.has(b.parentId) && !toDelete.has(b.id)) { toDelete.add(b.id); changed = true; }
        }
      }
      let nextState = state;
      const spriteSlots = state.entity.spriteSlots.map(slot => {
        if (!slot.boneId || !toDelete.has(slot.boneId)) return slot;
        const rebound = rebindSlot(nextState, slot, null);
        nextState = { ...nextState, entity: { ...nextState.entity, animations: rebound.animations } };
        return rebound.slot;
      });
      return {
        ...nextState, selectedBoneId: null,
        entity: {
          ...nextState.entity,
          bones: nextState.entity.bones.filter(b => !toDelete.has(b.id)),
          spriteSlots,
          animations: nextState.entity.animations.map(anim => ({
            ...anim,
            boneTimelines: anim.boneTimelines.filter(t => !toDelete.has(t.boneId)),
          })),
        },
      };
    }

    case "UPDATE_BONE": {
      const { id, ...updates } = action.payload;
      return { ...state, entity: { ...state.entity, bones: state.entity.bones.map(b => b.id === id ? { ...b, ...updates } : b) } };
    }

    case "RENAME_BONE": {
      const { id, name } = action.payload;
      return { ...state, entity: { ...state.entity, bones: state.entity.bones.map(b => b.id === id ? { ...b, name } : b) } };
    }

    case "REPARENT_BONE": {
      const { id, parentId } = action.payload;
      const bone = state.entity.bones.find(b => b.id === id);
      if (!bone || parentId === id) return state;
      if (parentId && isDescendant(state.entity.bones, id, parentId)) return state;
      const local = convertLocalPose(bone, state.entity.bones, parentId);
      const bones = state.entity.bones.map(b => b.id === id ? { ...b, parentId, ...local } : b);
      return {
        ...state,
        entity: {
          ...state.entity,
          bones,
          animations: convertKeys(state, id, parentId),
        },
      };
    }

    case "ADD_SLOT": {
      const id = generateId("slot");
      const view = resolveView(state);
      const boneWt = boneWorldAt(state, action.payload.boneId, view.frame, view.anim);
      const upright = action.payload.boneId ? uprightSpriteOnBone(boneWt) : { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
      const placed = {
        x: action.payload.x ?? upright.x,
        y: action.payload.y ?? upright.y,
        rotation: action.payload.rotation ?? upright.rotation,
        scaleX: action.payload.scaleX ?? upright.scaleX,
        scaleY: action.payload.scaleY ?? upright.scaleY,
      };
      const newSlot: SpriteSlot = {
        id, name: action.payload.name?.trim() || `sprite_${state.entity.spriteSlots.length}`,
        boneId: action.payload.boneId,
        image: action.payload.image ?? null,
        ...placed, alpha: 1,
        pivotX: 0.5, pivotY: 0.5, zIndex: state.entity.spriteSlots.length,
      };
      return { ...state, selectedSlotId: id, selectedBoneId: null, selectedCamera: false, entity: { ...state.entity, spriteSlots: [...state.entity.spriteSlots, newSlot] } };
    }

    case "DELETE_SLOT":
      return {
        ...state,
        selectedSlotId: null,
        mouthSlotId: state.mouthSlotId === action.payload ? null : state.mouthSlotId,
        entity: {
          ...state.entity,
          spriteSlots: state.entity.spriteSlots.filter(s => s.id !== action.payload),
          animations: state.entity.animations.map(anim => ({
            ...anim,
            spriteTimelines: (anim.spriteTimelines ?? []).filter(t => t.slotId !== action.payload),
          })),
        },
      };

    case "UPDATE_SLOT": {
      const { id, ...updates } = action.payload;
      const slot = state.entity.spriteSlots.find(item => item.id === id);
      if (!slot) return state;
      if (updates.boneId !== undefined && updates.boneId !== slot.boneId) {
        const rebound = rebindSlot(state, slot, updates.boneId);
        const { boneId: _boneId, ...rest } = updates;
        return {
          ...state,
          entity: {
            ...state.entity,
            spriteSlots: state.entity.spriteSlots.map(item => item.id === id ? { ...rebound.slot, ...rest } : item),
            animations: rebound.animations,
          },
        };
      }
      return { ...state, entity: { ...state.entity, spriteSlots: state.entity.spriteSlots.map(s => s.id === id ? { ...s, ...updates } : s) } };
    }

    case "REORDER_SLOTS": {
      const idOrder = action.payload;
      return {
        ...state,
        entity: {
          ...state.entity,
          spriteSlots: state.entity.spriteSlots.map(s => {
            const idx = idOrder.indexOf(s.id);
            return idx >= 0 ? { ...s, zIndex: idx } : s;
          }),
        },
      };
    }

    case "SET_ACTIVE_ANIMATION":
      return { ...state, activeAnimationId: action.payload, currentFrame: 0, isPlaying: false, playMode: "animation" };

    case "ADD_ANIMATION": {
      const id = generateId("anim");
      const newAnim: Animation = normalizeAnimation({ id, name: `animation_${state.entity.animations.length}`, length: 30, fps: 12, loop: true, boneTimelines: [], ...emptyAnimationFields() });
      return { ...state, activeAnimationId: id, currentFrame: 0, playMode: "animation", entity: { ...state.entity, animations: [...state.entity.animations, newAnim] } };
    }

    case "DELETE_ANIMATION": {
      if (state.entity.animations.length <= 1) return state;
      const remaining = state.entity.animations.filter(a => a.id !== action.payload);
      return {
        ...state,
        activeAnimationId: remaining[0].id,
        currentFrame: 0,
        entity: { ...state.entity, animations: remaining },
        scenes: state.scenes.map(scene => normalizeScene({
          ...scene,
          clips: scene.clips.filter(clip => clip.animationId !== action.payload),
        })),
      };
    }

    case "UPDATE_ANIMATION": {
      const { id, ...updates } = action.payload;
      return { ...state, entity: { ...state.entity, animations: state.entity.animations.map(a => a.id === id ? { ...a, ...updates } : a) } };
    }

    case "ADD_KEYFRAME": {
      const { boneId, frame, transform } = action.payload;
      return updateActiveAnimation(state, anim => {
        const existing = anim.boneTimelines.find(t => t.boneId === boneId);
        const newKey: BoneTimelineKey = { time: frame, curveType: "linear", transform };
        if (!existing) return { ...anim, boneTimelines: [...anim.boneTimelines, { boneId, keys: [newKey] }] };
        return {
          ...anim,
          boneTimelines: anim.boneTimelines.map(t =>
            t.boneId === boneId ? { ...t, keys: upsertKey(t.keys, newKey) } : t
          ),
        };
      });
    }

    case "DELETE_KEYFRAME": {
      const { boneId, time } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines
          .map(t => t.boneId === boneId ? { ...t, keys: t.keys.filter(k => k.time !== time) } : t)
          .filter(t => t.keys.length > 0),
      }));
    }

    case "UPDATE_KEYFRAME_CURVE": {
      const { boneId, time, curveType } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines.map(t =>
          t.boneId === boneId ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, curveType } : k) } : t
        ),
      }));
    }

    case "UPDATE_KEYFRAME_TRANSFORM": {
      const { boneId, time, transform } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines.map(t =>
          t.boneId === boneId ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, transform: { ...k.transform, ...transform } } : k) } : t
        ),
      }));
    }

    case "ADD_SPRITE_KEYFRAME": {
      const { slotId, frame, transform } = action.payload;
      return updateActiveAnimation(state, anim => {
        const existing = anim.spriteTimelines.find(t => t.slotId === slotId);
        const newKey: SpriteTimelineKey = { time: frame, curveType: "linear", transform };
        if (!existing) return { ...anim, spriteTimelines: [...anim.spriteTimelines, { slotId, keys: [newKey] }] };
        return {
          ...anim,
          spriteTimelines: anim.spriteTimelines.map(t =>
            t.slotId === slotId ? { ...t, keys: upsertKey(t.keys, newKey) } : t
          ),
        };
      });
    }

    case "DELETE_SPRITE_KEYFRAME": {
      const { slotId, time } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        spriteTimelines: anim.spriteTimelines
          .map(t => t.slotId === slotId ? { ...t, keys: t.keys.filter(k => k.time !== time) } : t)
          .filter(t => t.keys.length > 0),
      }));
    }

    case "ADD_CAMERA_KEY": {
      const { frame, transform } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        cameraKeys: upsertKey(anim.cameraKeys, { time: frame, curveType: "linear", transform }),
      }));
    }

    case "DELETE_CAMERA_KEY": {
      return updateActiveAnimation(state, anim => ({
        ...anim,
        cameraKeys: anim.cameraKeys.filter(k => k.time !== action.payload.time),
      }));
    }

    case "MOVE_KEY": {
      const { kind, id, from, to } = action.payload;
      if (from === to) return state;
      if (kind === "audio") {
        const patch = { start: Math.max(0, to) };
        if (state.playMode === "scene" && state.activeSceneId) {
          return updateScene(state, state.activeSceneId, scene => ({
            ...scene,
            audioClips: scene.audioClips.map(clip => clip.id === id ? { ...clip, ...patch } : clip),
          }));
        }
        return updateActiveAnimation(state, anim => ({
          ...anim,
          audioClips: anim.audioClips.map(clip => clip.id === id ? { ...clip, ...patch } : clip),
        }));
      }
      return {
        ...updateActiveAnimation(state, anim => {
          if (kind === "bone") {
            return {
              ...anim,
              boneTimelines: anim.boneTimelines.map(t => {
                if (t.boneId !== id) return t;
                const moving = t.keys.find(k => k.time === from);
                if (!moving || t.keys.some(k => k.time === to)) return t;
                return { ...t, keys: upsertKey(t.keys.filter(k => k.time !== from), { ...moving, time: to }) };
              }),
            };
          }
          if (kind === "sprite") {
            return {
              ...anim,
              spriteTimelines: anim.spriteTimelines.map(t => {
                if (t.slotId !== id) return t;
                const moving = t.keys.find(k => k.time === from);
                if (!moving || t.keys.some(k => k.time === to)) return t;
                return { ...t, keys: upsertKey(t.keys.filter(k => k.time !== from), { ...moving, time: to }) };
              }),
            };
          }
          if (kind === "camera") {
            const moving = anim.cameraKeys.find(k => k.time === from);
            if (!moving || anim.cameraKeys.some(k => k.time === to)) return anim;
            return { ...anim, cameraKeys: upsertKey(anim.cameraKeys.filter(k => k.time !== from), { ...moving, time: to }) };
          }
          if (kind === "event") {
            const moving = anim.events.find(e => e.id === id);
            if (!moving || anim.events.some(e => e.time === to && e.id !== id)) return anim;
            return { ...anim, events: anim.events.map(e => e.id === id ? { ...e, time: to } : e).sort((a, b) => a.time - b.time) };
          }
          return anim;
        }),
        selectedKey: { kind, id, time: to },
        currentFrame: to,
      };
    }

    case "UPDATE_KEY_CURVE": {
      const { kind, id, time, curveType } = action.payload;
      return updateActiveAnimation(state, anim => {
        if (kind === "bone") {
          return { ...anim, boneTimelines: anim.boneTimelines.map(t => t.boneId === id ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, curveType } : k) } : t) };
        }
        if (kind === "sprite") {
          return { ...anim, spriteTimelines: anim.spriteTimelines.map(t => t.slotId === id ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, curveType } : k) } : t) };
        }
        if (kind === "camera") {
          return { ...anim, cameraKeys: anim.cameraKeys.map(k => k.time === time ? { ...k, curveType } : k) };
        }
        return anim;
      });
    }

    case "PASTE_KEYS": {
      const { frame, bones, sprites, camera, events } = action.payload;
      return updateActiveAnimation(state, anim => {
        let next = anim;
        for (const item of bones) {
          const key = { ...item.key, time: frame };
          const existing = next.boneTimelines.find(t => t.boneId === item.boneId);
          next = existing
            ? { ...next, boneTimelines: next.boneTimelines.map(t => t.boneId === item.boneId ? { ...t, keys: upsertKey(t.keys, key) } : t) }
            : { ...next, boneTimelines: [...next.boneTimelines, { boneId: item.boneId, keys: [key] }] };
        }
        for (const item of sprites) {
          const key = { ...item.key, time: frame };
          const existing = next.spriteTimelines.find(t => t.slotId === item.slotId);
          next = existing
            ? { ...next, spriteTimelines: next.spriteTimelines.map(t => t.slotId === item.slotId ? { ...t, keys: upsertKey(t.keys, key) } : t) }
            : { ...next, spriteTimelines: [...next.spriteTimelines, { slotId: item.slotId, keys: [key] }] };
        }
        if (camera) next = { ...next, cameraKeys: upsertKey(next.cameraKeys, { ...camera, time: frame }) };
        if (events.length) {
          const pasted = events.map(event => ({ ...event, id: generateId("evt"), time: frame }));
          next = { ...next, events: [...next.events, ...pasted].sort((a, b) => a.time - b.time) };
        }
        return next;
      });
    }

    case "SET_PLAY_MODE": {
      const playMode = action.payload;
      if (playMode === "scene" && !state.activeSceneId && state.scenes[0]) {
        return { ...state, playMode, activeSceneId: state.scenes[0].id, currentFrame: 0, isPlaying: false };
      }
      return { ...state, playMode, currentFrame: 0, isPlaying: false };
    }

    case "ADD_SCENE": {
      const id = generateId("scene");
      const scene = normalizeScene({
        id,
        name: `scene_${state.scenes.length + 1}`,
        fps: state.entity.animations.find(a => a.id === state.activeAnimationId)?.fps ?? 12,
        length: 48,
        clips: [],
        audioClips: [],
      });
      return { ...state, scenes: [...state.scenes, scene], activeSceneId: id, playMode: "scene", currentFrame: 0, selectedBoneId: null, selectedSlotId: null, selectedCamera: false };
    }

    case "DELETE_SCENE": {
      const remaining = state.scenes.filter(scene => scene.id !== action.payload);
      return {
        ...state,
        scenes: remaining,
        activeSceneId: remaining[0]?.id ?? null,
        playMode: remaining.length ? state.playMode : "animation",
      };
    }

    case "SET_ACTIVE_SCENE":
      return { ...state, activeSceneId: action.payload, playMode: "scene", currentFrame: 0, isPlaying: false, selectedBoneId: null, selectedSlotId: null };

    case "UPDATE_SCENE": {
      const { id, ...updates } = action.payload;
      return updateScene(state, id, scene => ({ ...scene, ...updates }));
    }

    case "ADD_SCENE_CLIP": {
      const { sceneId, animationId } = action.payload;
      const anim = state.entity.animations.find(a => a.id === animationId);
      if (!anim) return state;
      return updateScene(state, sceneId, scene => {
        const start = scene.clips.reduce((max, clip) => Math.max(max, clip.start + clip.duration), 0);
        const clip: SceneClip = { id: generateId("sclip"), animationId, start, duration: Math.max(1, anim.length) };
        const next = { ...scene, clips: [...scene.clips, clip] };
        next.length = sceneLength(next);
        return next;
      });
    }

    case "UPDATE_SCENE_CLIP": {
      const { sceneId, clipId, ...updates } = action.payload;
      return updateScene(state, sceneId, scene => {
        const next = {
          ...scene,
          clips: scene.clips.map(clip => clip.id === clipId ? { ...clip, ...updates } : clip),
        };
        next.length = sceneLength(next);
        return next;
      });
    }

    case "DELETE_SCENE_CLIP": {
      const { sceneId, clipId } = action.payload;
      return updateScene(state, sceneId, scene => {
        const next = { ...scene, clips: scene.clips.filter(clip => clip.id !== clipId) };
        next.length = sceneLength(next);
        return next;
      });
    }

    case "ADD_AUDIO_ASSET":
      return { ...state, audioAssets: [...state.audioAssets, action.payload] };

    case "DELETE_AUDIO_ASSET":
      return {
        ...state,
        audioAssets: state.audioAssets.filter(asset => asset.id !== action.payload),
        entity: {
          ...state.entity,
          animations: state.entity.animations.map(anim => ({
            ...anim,
            audioClips: (anim.audioClips ?? []).filter(clip => clip.assetId !== action.payload),
          })),
        },
        scenes: state.scenes.map(scene => ({
          ...scene,
          audioClips: scene.audioClips.filter(clip => clip.assetId !== action.payload),
        })),
      };

    case "ADD_AUDIO_CLIP": {
      const clip: AudioClip = { ...action.payload.clip, id: action.payload.clip.id || generateId("aclip") };
      if (action.payload.target === "scene") {
        const scene = activeScene(state);
        if (!scene) return state;
        return updateScene(state, scene.id, current => ({ ...current, audioClips: [...current.audioClips, clip] }));
      }
      return updateActiveAnimation(state, anim => ({ ...anim, audioClips: [...anim.audioClips, clip] }));
    }

    case "UPDATE_AUDIO_CLIP": {
      const { target, id, ...updates } = action.payload;
      if (target === "scene" && state.activeSceneId) {
        return updateScene(state, state.activeSceneId, scene => ({
          ...scene,
          audioClips: scene.audioClips.map(clip => clip.id === id ? { ...clip, ...updates } : clip),
        }));
      }
      return updateActiveAnimation(state, anim => ({
        ...anim,
        audioClips: anim.audioClips.map(clip => clip.id === id ? { ...clip, ...updates } : clip),
      }));
    }

    case "DELETE_AUDIO_CLIP": {
      const { target, id } = action.payload;
      if (target === "scene" && state.activeSceneId) {
        return updateScene(state, state.activeSceneId, scene => ({
          ...scene,
          audioClips: scene.audioClips.filter(clip => clip.id !== id),
        }));
      }
      return updateActiveAnimation(state, anim => ({
        ...anim,
        audioClips: anim.audioClips.filter(clip => clip.id !== id),
      }));
    }

    case "ADD_EVENT": {
      const event: AnimEvent = { id: generateId("evt"), time: action.payload.time, mouth: action.payload.mouth };
      return updateActiveAnimation(state, anim => ({
        ...anim,
        events: [...anim.events.filter(item => item.time !== event.time), event].sort((a, b) => a.time - b.time),
      }));
    }

    case "DELETE_EVENT":
      return updateActiveAnimation(state, anim => ({
        ...anim,
        events: anim.events.filter(event => event.id !== action.payload),
      }));

    case "UPDATE_MOUTH":
      return {
        ...state,
        mouthSlotId: action.payload.mouthSlotId !== undefined ? action.payload.mouthSlotId : state.mouthSlotId,
        mouthImages: { ...defaultMouthImages, ...state.mouthImages, ...(action.payload.mouthImages ?? {}) },
      };

    default:
      return state;
  }
}

export { spriteTransformOf, cameraKeyFromState };
