import { ProjectState, Bone, SpriteSlot, Animation, BoneTimeline, BoneTimelineKey, BackgroundSettings, CameraSettings, OnionSkinSettings } from "./types";

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_BONE_COLORS = ["#8888ff", "#ff88aa", "#88ffaa", "#ffaa44", "#44aaff", "#ffff44", "#ff44ff"];
function getBoneColor(idx: number) { return DEFAULT_BONE_COLORS[idx % DEFAULT_BONE_COLORS.length]; }

const defaultBackground: BackgroundSettings = {
  type: "color", color: "#1a1a2e", color2: "#0a0a1a", gradientAngle: 180, image: null,
};

const defaultCamera: CameraSettings = {
  x: 0, y: -100, width: 400, height: 300, rotation: 0, visible: true,
};

const defaultOnionSkin: OnionSkinSettings = {
  enabled: false, before: 2, after: 2, step: 2, opacity: 0.4,
};

export const initialProjectState: ProjectState = {
  entity: {
    id: "entity-1",
    name: "Character",
    bones: [
      // Local +X follows bone length. Parent rotation -90° points the spine upward.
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
      {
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
        spriteTimelines: []
      }
    ]
  },
  activeAnimationId: "anim-1",
  currentFrame: 0,
  isPlaying: false,
  selectedBoneId: "root",
  selectedSlotId: null,
  tool: "select",
  zoom: 1,
  panX: 0,
  panY: 0,
  showGrid: true,
  snap: false,
  autoKey: true,
  onionSkin: defaultOnionSkin,
  background: defaultBackground,
  camera: defaultCamera,
  showExportModal: false,
};

export type Action =
  | { type: "SET_STATE"; payload: ProjectState }
  | { type: "LOAD_PROJECT"; payload: ProjectState }
  | { type: "SET_PLAYING"; payload: boolean }
  | { type: "SET_FRAME"; payload: number }
  | { type: "SELECT_BONE"; payload: string | null }
  | { type: "SELECT_SLOT"; payload: string | null }
  | { type: "SET_TOOL"; payload: ProjectState["tool"] }
  | { type: "UPDATE_VIEWPORT"; payload: { zoom?: number; panX?: number; panY?: number } }
  | { type: "TOGGLE_GRID" }
  | { type: "TOGGLE_SNAP" }
  | { type: "TOGGLE_AUTO_KEY" }
  | { type: "TOGGLE_ONION_SKIN" }
  | { type: "UPDATE_ONION_SKIN"; payload: Partial<OnionSkinSettings> }
  | { type: "ADD_BONE"; payload: { parentId: string | null; x: number; y: number } }
  | { type: "DELETE_BONE"; payload: string }
  | { type: "UPDATE_BONE"; payload: { id: string } & Partial<Bone> }
  | { type: "RENAME_BONE"; payload: { id: string; name: string } }
  | { type: "ADD_SLOT"; payload: { boneId: string | null; name?: string; image?: string | null } }
  | { type: "DELETE_SLOT"; payload: string }
  | { type: "UPDATE_SLOT"; payload: { id: string } & Partial<SpriteSlot> }
  | { type: "REORDER_SLOTS"; payload: string[] }   // ordered array of slot ids → assigns zIndex by position
  | { type: "SET_ACTIVE_ANIMATION"; payload: string }
  | { type: "ADD_ANIMATION" }
  | { type: "DELETE_ANIMATION"; payload: string }
  | { type: "UPDATE_ANIMATION"; payload: { id: string; name?: string; length?: number; fps?: number; loop?: boolean } }
  | { type: "ADD_KEYFRAME"; payload: { boneId: string; frame: number; transform: BoneTimelineKey["transform"] } }
  | { type: "DELETE_KEYFRAME"; payload: { boneId: string; time: number } }
  | { type: "UPDATE_KEYFRAME_CURVE"; payload: { boneId: string; time: number; curveType: BoneTimelineKey["curveType"] } }
  | { type: "UPDATE_KEYFRAME_TRANSFORM"; payload: { boneId: string; time: number; transform: Partial<BoneTimelineKey["transform"]> } }
  | { type: "UPDATE_BACKGROUND"; payload: Partial<BackgroundSettings> }
  | { type: "UPDATE_CAMERA"; payload: Partial<CameraSettings> }
  | { type: "TOGGLE_CAMERA_VISIBLE" }
  | { type: "SHOW_EXPORT_MODAL"; payload: boolean };

function updateActiveAnimation(state: ProjectState, updater: (anim: Animation) => Animation): ProjectState {
  return {
    ...state,
    entity: {
      ...state.entity,
      animations: state.entity.animations.map(a =>
        a.id === state.activeAnimationId ? updater(a) : a
      )
    }
  };
}

export function reducer(state: ProjectState, action: Action): ProjectState {
  switch (action.type) {
    case "SET_STATE":
    case "LOAD_PROJECT":
      return {
        ...initialProjectState,
        ...action.payload,
        autoKey: action.payload.autoKey ?? true,
        onionSkin: action.payload.onionSkin ?? defaultOnionSkin,
        background: action.payload.background ?? defaultBackground,
        camera: action.payload.camera ?? defaultCamera,
      };

    case "SET_PLAYING":       return { ...state, isPlaying: action.payload };
    case "SET_FRAME":         return { ...state, currentFrame: Math.max(0, action.payload) };
    case "SELECT_BONE":       return { ...state, selectedBoneId: action.payload, selectedSlotId: null };
    case "SELECT_SLOT":       return { ...state, selectedSlotId: action.payload, selectedBoneId: null };
    case "SET_TOOL":          return { ...state, tool: action.payload };
    case "UPDATE_VIEWPORT":   return { ...state, ...action.payload };
    case "TOGGLE_GRID":        return { ...state, showGrid: !state.showGrid };
    case "TOGGLE_SNAP":        return { ...state, snap: !state.snap };
    case "TOGGLE_AUTO_KEY":    return { ...state, autoKey: !state.autoKey };
    case "TOGGLE_ONION_SKIN":  return { ...state, onionSkin: { ...state.onionSkin, enabled: !state.onionSkin.enabled } };
    case "UPDATE_ONION_SKIN":  return { ...state, onionSkin: { ...state.onionSkin, ...action.payload } };
    case "SHOW_EXPORT_MODAL": return { ...state, showExportModal: action.payload };
    case "UPDATE_BACKGROUND": return { ...state, background: { ...state.background, ...action.payload } };
    case "UPDATE_CAMERA":     return { ...state, camera: { ...state.camera, ...action.payload } };
    case "TOGGLE_CAMERA_VISIBLE": return { ...state, camera: { ...state.camera, visible: !state.camera.visible } };

    case "ADD_BONE": {
      const id = generateId("bone");
      const newBone: Bone = {
        id, name: `bone_${state.entity.bones.length}`,
        parentId: action.payload.parentId,
        x: action.payload.x, y: action.payload.y,
        rotation: 0, scaleX: 1, scaleY: 1, length: 50, alpha: 1,
        color: getBoneColor(state.entity.bones.length),
      };
      return { ...state, selectedBoneId: id, entity: { ...state.entity, bones: [...state.entity.bones, newBone] } };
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
      return {
        ...state, selectedBoneId: null,
        entity: {
          ...state.entity,
          bones: state.entity.bones.filter(b => !toDelete.has(b.id)),
          spriteSlots: state.entity.spriteSlots.map(s =>
            s.boneId && toDelete.has(s.boneId) ? { ...s, boneId: null } : s
          )
        }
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

    case "ADD_SLOT": {
      const id = generateId("slot");
      const newSlot: SpriteSlot = {
        id, name: action.payload.name?.trim() || `sprite_${state.entity.spriteSlots.length}`,
        boneId: action.payload.boneId,
        image: action.payload.image ?? null,
        x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1,
        pivotX: 0.5, pivotY: 0.5, zIndex: state.entity.spriteSlots.length
      };
      return { ...state, selectedSlotId: id, selectedBoneId: null, entity: { ...state.entity, spriteSlots: [...state.entity.spriteSlots, newSlot] } };
    }

    case "DELETE_SLOT":
      return { ...state, selectedSlotId: null, entity: { ...state.entity, spriteSlots: state.entity.spriteSlots.filter(s => s.id !== action.payload) } };

    case "UPDATE_SLOT": {
      const { id, ...updates } = action.payload;
      return { ...state, entity: { ...state.entity, spriteSlots: state.entity.spriteSlots.map(s => s.id === id ? { ...s, ...updates } : s) } };
    }

    case "REORDER_SLOTS": {
      // action.payload is the new ordered list of slot ids; assign zIndex by position
      const idOrder = action.payload;
      return {
        ...state,
        entity: {
          ...state.entity,
          spriteSlots: state.entity.spriteSlots.map(s => {
            const idx = idOrder.indexOf(s.id);
            return idx >= 0 ? { ...s, zIndex: idx } : s;
          })
        }
      };
    }

    case "SET_ACTIVE_ANIMATION":
      return { ...state, activeAnimationId: action.payload, currentFrame: 0, isPlaying: false };

    case "ADD_ANIMATION": {
      const id = generateId("anim");
      const newAnim: Animation = { id, name: `animation_${state.entity.animations.length}`, length: 30, fps: 12, loop: true, boneTimelines: [], spriteTimelines: [] };
      return { ...state, activeAnimationId: id, currentFrame: 0, entity: { ...state.entity, animations: [...state.entity.animations, newAnim] } };
    }

    case "DELETE_ANIMATION": {
      if (state.entity.animations.length <= 1) return state;
      const remaining = state.entity.animations.filter(a => a.id !== action.payload);
      return { ...state, activeAnimationId: remaining[0].id, currentFrame: 0, entity: { ...state.entity, animations: remaining } };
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
            t.boneId === boneId ? { ...t, keys: [...t.keys.filter(k => k.time !== frame), newKey].sort((a, b) => a.time - b.time) } : t
          )
        };
      });
    }

    case "DELETE_KEYFRAME": {
      const { boneId, time } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines
          .map(t => t.boneId === boneId ? { ...t, keys: t.keys.filter(k => k.time !== time) } : t)
          .filter(t => t.keys.length > 0)
      }));
    }

    case "UPDATE_KEYFRAME_CURVE": {
      const { boneId, time, curveType } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines.map(t =>
          t.boneId === boneId ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, curveType } : k) } : t
        )
      }));
    }

    case "UPDATE_KEYFRAME_TRANSFORM": {
      const { boneId, time, transform } = action.payload;
      return updateActiveAnimation(state, anim => ({
        ...anim,
        boneTimelines: anim.boneTimelines.map(t =>
          t.boneId === boneId ? { ...t, keys: t.keys.map(k => k.time === time ? { ...k, transform: { ...k.transform, ...transform } } : k) } : t
        )
      }));
    }

    default:
      return state;
  }
}
