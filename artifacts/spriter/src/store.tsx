import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import {
  ASPECT_PRESETS,
  cameraKeyFromPose,
  resolveCameraPose,
  upsertCameraKey,
} from "./engine/camera";
import {
  bakeComposition,
  compositionDuration,
  getActiveComposition,
  resolveCompositionTime,
} from "./engine/composition";
import {
  boneHasSelectedAncestor,
  computeWorldTransforms,
  getBoneLocal,
  worldDeltaToLocal,
} from "./engine/bones";
import { sampleBoneTrack, upsertKey } from "./engine/interpolate";
import { uid } from "./engine/math";
import { migrateProject } from "./engine/migrate";
import { createEmptyProject } from "./engine/sample";
import { selectionItems } from "./engine/selection";
import type {
  Animation,
  AudioAsset,
  AudioClip,
  Bone,
  BoneKeyframe,
  Camera,
  CameraPose,
  Composition,
  CurveType,
  EditMode,
  Layer,
  LeftTab,
  PlayMode,
  Project,
  Selection,
  SelectionItem,
  SpriteSlot,
  TimelineEvent,
  Tool,
  Transform,
} from "./types";

const STORAGE_KEY = "bonetoon-project-v7";

export type EditorState = {
  project: Project;
  selection: Selection;
  tool: Tool;
  mode: EditMode;
  playMode: PlayMode;
  leftTab: LeftTab;
  time: number;
  playing: boolean;
  autoKey: boolean;
  onionSkin: boolean;
  showGrid: boolean;
  showBones: boolean;
  showCamera: boolean;
  cameraCrop: boolean;
  snap: boolean;
  zoom: number;
  panX: number;
  panY: number;
  defaultCurve: CurveType;
  past: Project[];
  future: Project[];
};

type Action =
  | { type: "SET_PROJECT"; project: Project; pushHistory?: boolean }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "SELECT"; selection: Selection }
  | { type: "SELECT_ALL" }
  | {
      type: "MOVE_SELECTION";
      dx: number;
      dy: number;
      items?: SelectionItem[];
      recordHistory?: boolean;
    }
  | { type: "SET_TOOL"; tool: Tool }
  | { type: "SET_MODE"; mode: EditMode }
  | { type: "SET_PLAY_MODE"; playMode: PlayMode }
  | { type: "SET_LEFT_TAB"; tab: LeftTab }
  | { type: "SET_TIME"; time: number }
  | { type: "SET_PLAYING"; playing: boolean }
  | {
      type: "TOGGLE";
      key:
        | "autoKey"
        | "onionSkin"
        | "showGrid"
        | "showBones"
        | "showCamera"
        | "cameraCrop"
        | "snap";
    }
  | { type: "UPDATE_CAMERA"; patch: Partial<Camera>; recordHistory?: boolean }
  | { type: "SET_CAMERA_POSE"; pose: Partial<CameraPose>; recordHistory?: boolean }
  | { type: "INSERT_CAMERA_KEY" }
  | { type: "SET_ASPECT"; aspect: string }
  | { type: "ADD_AUDIO_ASSET"; asset: AudioAsset; placeOnTimeline?: boolean }
  | { type: "ADD_AUDIO_CLIP"; clip: AudioClip; target: "animation" | "composition" }
  | { type: "UPDATE_AUDIO_CLIP"; id: string; patch: Partial<AudioClip>; target: "animation" | "composition" }
  | { type: "DELETE_AUDIO_CLIP"; id: string; target: "animation" | "composition" }
  | { type: "ADD_EVENT"; event: TimelineEvent }
  | { type: "UPDATE_EVENT"; id: string; patch: Partial<TimelineEvent> }
  | { type: "DELETE_EVENT"; id: string }
  | { type: "SET_VIEW"; zoom?: number; panX?: number; panY?: number }
  | {
      type: "UPDATE_BONE";
      id: string;
      patch: Partial<Bone>;
      rest?: Partial<Transform>;
      animate?: Partial<Transform>;
      recordHistory?: boolean;
    }
  | {
      type: "UPDATE_SPRITE";
      id: string;
      patch: Partial<SpriteSlot>;
      local?: Partial<Transform>;
      recordHistory?: boolean;
    }
  | { type: "PATCH_ANIMATION"; id: string; patch: Partial<Animation> }
  | { type: "ADD_BONE"; parentId: string | null; x: number; y: number; tipX: number; tipY: number }
  | { type: "ADD_SPRITE"; boneId: string | null }
  | { type: "DELETE_SELECTION" }
  | { type: "SET_ANIMATION"; id: string }
  | { type: "ADD_ANIMATION" }
  | { type: "RENAME_ANIMATION"; id: string; name: string }
  | { type: "SET_DURATION"; duration: number }
  | { type: "INSERT_BONE_KEY" }
  | {
      type: "ADD_IMAGE";
      name: string;
      dataUrl: string;
      width: number;
      height: number;
      spriteId?: string;
      asBackground?: boolean;
    }
  | {
      type: "ADD_IMAGES";
      images: Array<{
        name: string;
        dataUrl: string;
        width: number;
        height: number;
      }>;
    }
  | { type: "REORDER_SPRITES"; layerId: string; orderedIds: string[] }
  | { type: "RENAME_PROJECT"; name: string }
  | { type: "PUSH_HISTORY" }
  | { type: "SET_ACTIVE_LAYER"; id: string }
  | { type: "ADD_LAYER"; name?: string }
  | { type: "UPDATE_LAYER"; id: string; patch: Partial<Layer> }
  | { type: "DELETE_LAYER"; id: string }
  | { type: "MOVE_LAYER"; id: string; direction: -1 | 1 }
  | { type: "SET_COMPOSITION"; id: string }
  | { type: "ADD_COMPOSITION" }
  | { type: "RENAME_COMPOSITION"; id: string; name: string }
  | { type: "PATCH_COMPOSITION"; id: string; patch: Partial<Composition> }
  | { type: "ADD_CLIP"; animationId: string }
  | { type: "REMOVE_CLIP"; clipId: string }
  | { type: "MOVE_CLIP"; clipId: string; direction: -1 | 1 }
  | { type: "BAKE_COMPOSITION" };

function cloneProject(p: Project): Project {
  return structuredClone(p);
}

function pushPast(state: EditorState): Pick<EditorState, "past" | "future"> {
  return {
    past: [...state.past.slice(-40), cloneProject(state.project)],
    future: [],
  };
}

function activeAnim(project: Project): Animation {
  return (
    project.animations.find((a) => a.id === project.activeAnimationId) ??
    project.animations[0]
  );
}

function withAnim(project: Project, anim: Animation): Project {
  return {
    ...project,
    animations: project.animations.map((a) => (a.id === anim.id ? anim : a)),
  };
}

function ensureBoneKey(
  project: Project,
  boneId: string,
  time: number,
  transform: Transform,
  curve: CurveType,
): Project {
  const anim = activeAnim(project);
  const keys = anim.boneTracks[boneId] ?? [];
  const nextKeys = upsertKey(keys, {
    time,
    ...transform,
    curve,
  } satisfies BoneKeyframe);
  return withAnim(project, {
    ...anim,
    boneTracks: { ...anim.boneTracks, [boneId]: nextKeys },
  });
}

function withComp(project: Project, comp: Composition): Project {
  return {
    ...project,
    compositions: project.compositions.map((c) => (c.id === comp.id ? comp : c)),
  };
}

function applyImageImport(
  project: Project,
  selection: Selection,
  action: {
    name: string;
    dataUrl: string;
    width: number;
    height: number;
    spriteId?: string;
    asBackground?: boolean;
  },
): { project: Project; selection: Selection } {
  const image = {
    id: uid("img"),
    name: action.name,
    dataUrl: action.dataUrl,
    width: action.width,
    height: action.height,
  };
  let sprites = project.sprites;
  let nextSelection = selection;
  if (action.spriteId) {
    sprites = sprites.map((s) =>
      s.id === action.spriteId
        ? {
            ...s,
            imageId: image.id,
            width: action.width,
            height: action.height,
          }
        : s,
    );
  } else if (action.asBackground) {
    const bg =
      project.layers.find((l) => l.kind === "background") ?? project.layers[0];
    const spr: SpriteSlot = {
      id: uid("spr"),
      name: action.name || "Фон",
      boneId: null,
      layerId: bg.id,
      imageId: image.id,
      fill: "#7eb8da",
      width: Math.max(action.width, project.camera.width),
      height: Math.max(action.height, project.camera.height),
      pivotX: 0.5,
      pivotY: 0.5,
      local: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
      zIndex: -10,
      visible: true,
    };
    sprites = [...sprites, spr];
    nextSelection = { kind: "sprite", id: spr.id };
  } else {
    const boneId =
      selection?.kind === "bone"
        ? selection.id
        : selection?.kind === "multi"
          ? (selection.items.find((item) => item.kind === "bone")?.id ?? null)
          : null;
    const layerId =
      (boneId
        ? project.bones.find((b) => b.id === boneId)?.layerId
        : null) ?? project.activeLayerId;
    const layerMaxZ = sprites
      .filter((s) => s.layerId === layerId)
      .reduce((m, s) => Math.max(m, s.zIndex), -1);
    const spr: SpriteSlot = {
      id: uid("spr"),
      name: action.name,
      boneId,
      layerId,
      imageId: image.id,
      fill: "#cccccc",
      width: action.width,
      height: action.height,
      pivotX: 0.5,
      pivotY: 0.5,
      local: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
      zIndex: layerMaxZ + 1,
      visible: true,
    };
    sprites = [...sprites, spr];
    nextSelection = { kind: "sprite", id: spr.id };
  }
  return {
    project: {
      ...project,
      images: [...project.images, image],
      sprites,
    },
    selection: nextSelection,
  };
}

function initialState(): EditorState {
  let project = createEmptyProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) project = migrateProject(JSON.parse(raw));
  } catch {
    /* ignore */
  }
  return {
    project,
    selection: null,
    tool: "select",
    mode: "animate",
    playMode: "animation",
    leftTab: "hierarchy",
    time: 0,
    playing: false,
    autoKey: true,
    onionSkin: true,
    showGrid: true,
    showBones: true,
    showCamera: true,
    cameraCrop: true,
    snap: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    defaultCurve: "easeInOut",
    past: [],
    future: [],
  };
}

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "PUSH_HISTORY":
      return { ...state, ...pushPast(state) };
    case "SET_PROJECT":
      return {
        ...state,
        ...(action.pushHistory === false ? {} : pushPast(state)),
        project: migrateProject(action.project),
        selection: null,
        time: 0,
        playing: false,
      };
    case "UNDO": {
      if (!state.past.length) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        project: previous,
        past: state.past.slice(0, -1),
        future: [cloneProject(state.project), ...state.future],
        playing: false,
      };
    }
    case "REDO": {
      if (!state.future.length) return state;
      const next = state.future[0];
      return {
        ...state,
        project: next,
        past: [...state.past, cloneProject(state.project)],
        future: state.future.slice(1),
        playing: false,
      };
    }
    case "SELECT":
      return { ...state, selection: action.selection };
    case "SELECT_ALL": {
      const layerOk = (layerId: string) => {
        const layer = state.project.layers.find((l) => l.id === layerId);
        return layer?.visible !== false && !layer?.locked;
      };
      const items = [
        ...state.project.bones
          .filter((b) => layerOk(b.layerId))
          .map((b) => ({ kind: "bone" as const, id: b.id })),
        ...state.project.sprites
          .filter((s) => s.visible && layerOk(s.layerId))
          .map((s) => ({ kind: "sprite" as const, id: s.id })),
      ];
      if (!items.length) return { ...state, selection: null };
      if (items.length === 1) return { ...state, selection: items[0] };
      return { ...state, selection: { kind: "multi", items } };
    }
    case "MOVE_SELECTION": {
      if (state.playMode === "composition") return state;
      const items = action.items?.length
        ? action.items
        : selectionItems(state.selection);
      if (!items.length) return state;
      const hist = action.recordHistory === false ? {} : pushPast(state);
      const useAnim = state.mode === "animate";
      const anim = activeAnim(state.project);
      const world = computeWorldTransforms(
        state.project.bones,
        anim,
        state.time,
        useAnim,
      );
      const selectedBones = new Set(
        items.filter((item) => item.kind === "bone").map((item) => item.id),
      );
      const bonesById = new Map(state.project.bones.map((b) => [b.id, b]));
      const layerLocked = (layerId: string) =>
        Boolean(state.project.layers.find((l) => l.id === layerId)?.locked);

      let project = state.project;
      for (const id of selectedBones) {
        const bone = bonesById.get(id);
        if (!bone || layerLocked(bone.layerId)) continue;
        if (boneHasSelectedAncestor(bone, selectedBones, bonesById)) continue;
        const local = getBoneLocal(bone, anim, state.time, useAnim);
        const parentWorld = bone.parentId ? world.get(bone.parentId) : null;
        const delta = parentWorld
          ? worldDeltaToLocal(
              parentWorld.worldRotation,
              parentWorld.worldScaleX,
              parentWorld.worldScaleY,
              action.dx,
              action.dy,
            )
          : { x: action.dx, y: action.dy };
        const nextLocal = { x: local.x + delta.x, y: local.y + delta.y };
        if (!useAnim) {
          project = {
            ...project,
            bones: project.bones.map((b) =>
              b.id === bone.id ? { ...b, rest: { ...b.rest, ...nextLocal } } : b,
            ),
          };
        } else {
          const keys = anim.boneTracks[bone.id] ?? [];
          const shouldKey =
            state.autoKey ||
            keys.some((k) => Math.abs(k.time - state.time) <= 1);
          if (shouldKey) {
            const sampled = sampleBoneTrack(
              activeAnim(project).boneTracks[bone.id],
              state.time,
              bone.rest,
            );
            project = ensureBoneKey(
              project,
              bone.id,
              state.time,
              { ...sampled, ...nextLocal },
              state.defaultCurve,
            );
          }
        }
      }

      const selectedSprites = new Set(
        items.filter((item) => item.kind === "sprite").map((item) => item.id),
      );
      project = {
        ...project,
        sprites: project.sprites.map((sprite) => {
          if (!selectedSprites.has(sprite.id) || layerLocked(sprite.layerId)) {
            return sprite;
          }
          if (sprite.boneId) {
            const bone = bonesById.get(sprite.boneId);
            if (
              bone &&
              (selectedBones.has(bone.id) ||
                boneHasSelectedAncestor(bone, selectedBones, bonesById))
            ) {
              return sprite;
            }
            const boneWorld = sprite.boneId ? world.get(sprite.boneId) : null;
            if (boneWorld) {
              const delta = worldDeltaToLocal(
                boneWorld.worldRotation,
                boneWorld.worldScaleX,
                boneWorld.worldScaleY,
                action.dx,
                action.dy,
              );
              return {
                ...sprite,
                local: {
                  ...sprite.local,
                  x: sprite.local.x + delta.x,
                  y: sprite.local.y + delta.y,
                },
              };
            }
          }
          return {
            ...sprite,
            local: {
              ...sprite.local,
              x: sprite.local.x + action.dx,
              y: sprite.local.y + action.dy,
            },
          };
        }),
      };

      return { ...state, ...hist, project };
    }
    case "SET_TOOL":
      return { ...state, tool: action.tool };
    case "SET_MODE":
      return { ...state, mode: action.mode, playing: false };
    case "SET_PLAY_MODE":
      return { ...state, playMode: action.playMode, time: 0, playing: false };
    case "SET_LEFT_TAB":
      return { ...state, leftTab: action.tab };
    case "SET_TIME":
      return { ...state, time: Math.max(0, action.time) };
    case "SET_PLAYING":
      return { ...state, playing: action.playing };
    case "TOGGLE":
      return { ...state, [action.key]: !state[action.key] };
    case "SET_VIEW":
      return {
        ...state,
        zoom: action.zoom ?? state.zoom,
        panX: action.panX ?? state.panX,
        panY: action.panY ?? state.panY,
      };
    case "RENAME_PROJECT":
      return {
        ...state,
        ...pushPast(state),
        project: { ...state.project, name: action.name },
      };
    case "SET_ANIMATION":
      return {
        ...state,
        playMode: "animation",
        project: { ...state.project, activeAnimationId: action.id },
        time: 0,
        playing: false,
      };
    case "ADD_ANIMATION": {
      const id = uid("anim");
      const anim: Animation = {
        id,
        name: `Анимация ${state.project.animations.length + 1}`,
        duration: 2000,
        fps: 24,
        loop: true,
        boneTracks: {},
        spriteTracks: {},
        cameraTrack: [],
        audioClips: [],
        events: [],
      };
      return {
        ...state,
        ...pushPast(state),
        playMode: "animation",
        project: {
          ...state.project,
          animations: [...state.project.animations, anim],
          activeAnimationId: id,
        },
        time: 0,
      };
    }
    case "RENAME_ANIMATION":
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          animations: state.project.animations.map((a) =>
            a.id === action.id ? { ...a, name: action.name } : a,
          ),
        },
      };
    case "SET_DURATION": {
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          duration: Math.max(100, action.duration),
        }),
      };
    }
    case "UPDATE_BONE": {
      if (state.playMode === "composition") return state;
      const layer = state.project.layers.find(
        (l) =>
          l.id ===
          state.project.bones.find((b) => b.id === action.id)?.layerId,
      );
      if (layer?.locked) return state;
      const hist = action.recordHistory === false ? {} : pushPast(state);
      let project = {
        ...state.project,
        bones: state.project.bones.map((b) => {
          if (b.id !== action.id) return b;
          return {
            ...b,
            ...action.patch,
            rest: action.rest ? { ...b.rest, ...action.rest } : b.rest,
          };
        }),
      };
      if (state.mode === "animate" && action.animate) {
        const bone = project.bones.find((b) => b.id === action.id)!;
        const anim = activeAnim(project);
        const sampled = sampleBoneTrack(
          anim.boneTracks[action.id],
          state.time,
          bone.rest,
        );
        const next = { ...sampled, ...action.animate };
        const keys = anim.boneTracks[action.id] ?? [];
        if (
          state.autoKey ||
          keys.some((k) => Math.abs(k.time - state.time) <= 1)
        ) {
          project = ensureBoneKey(
            project,
            action.id,
            state.time,
            next,
            state.defaultCurve,
          );
        }
      }
      return { ...state, ...hist, project };
    }
    case "UPDATE_SPRITE": {
      if (state.playMode === "composition") return state;
      const hist = action.recordHistory === false ? {} : pushPast(state);
      return {
        ...state,
        ...hist,
        project: {
          ...state.project,
          sprites: state.project.sprites.map((s) => {
            if (s.id !== action.id) return s;
            return {
              ...s,
              ...action.patch,
              local: action.local ? { ...s.local, ...action.local } : s.local,
            };
          }),
        },
      };
    }
    case "PATCH_ANIMATION":
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          animations: state.project.animations.map((a) =>
            a.id === action.id ? { ...a, ...action.patch } : a,
          ),
        },
      };
    case "ADD_BONE": {
      const dx = action.tipX - action.x;
      const dy = action.tipY - action.y;
      const length = Math.max(12, Math.hypot(dx, dy));
      const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
      const parent = action.parentId
        ? state.project.bones.find((b) => b.id === action.parentId)
        : null;
      const layerId =
        parent?.layerId ??
        state.project.activeLayerId ??
        state.project.layers[0]?.id;
      const bone: Bone = {
        id: uid("bone"),
        name: `Кость ${state.project.bones.length + 1}`,
        parentId: action.parentId,
        layerId,
        length,
        color: "#d4a574",
        rest: {
          x: parent ? parent.length : action.x,
          y: parent ? 0 : action.y,
          rotation,
          scaleX: 1,
          scaleY: 1,
        },
      };
      return {
        ...state,
        ...pushPast(state),
        project: { ...state.project, bones: [...state.project.bones, bone] },
        selection: { kind: "bone", id: bone.id },
        tool: "select",
      };
    }
    case "ADD_SPRITE": {
      const spr: SpriteSlot = {
        id: uid("spr"),
        name: `Спрайт ${state.project.sprites.length + 1}`,
        boneId: action.boneId,
        layerId:
          (action.boneId
            ? state.project.bones.find((b) => b.id === action.boneId)?.layerId
            : null) ?? state.project.activeLayerId,
        imageId: null,
        fill: "#7eb8a4",
        width: 48,
        height: 48,
        pivotX: 0.5,
        pivotY: 0.5,
        local: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
        zIndex: state.project.sprites.length,
        visible: true,
      };
      return {
        ...state,
        ...pushPast(state),
        project: { ...state.project, sprites: [...state.project.sprites, spr] },
        selection: { kind: "sprite", id: spr.id },
      };
    }
    case "DELETE_SELECTION": {
      if (!state.selection || state.selection.kind === "camera") return state;
      const items = selectionItems(state.selection);
      if (!items.length) return state;
      const hist = pushPast(state);
      const boneIds = items.filter((i) => i.kind === "bone").map((i) => i.id);
      const spriteIds = new Set(
        items.filter((i) => i.kind === "sprite").map((i) => i.id),
      );
      const removeIds = new Set<string>();
      const queue = [...boneIds];
      while (queue.length) {
        const cur = queue.pop()!;
        if (removeIds.has(cur)) continue;
        removeIds.add(cur);
        for (const b of state.project.bones) {
          if (b.parentId === cur) queue.push(b.id);
        }
      }
      let bones = state.project.bones.filter((b) => !removeIds.has(b.id));
      if (!bones.length) bones = state.project.bones.slice(0, 1);
      const keptBoneIds = new Set(bones.map((b) => b.id));
      const sprites = state.project.sprites
        .filter((s) => !spriteIds.has(s.id))
        .map((s) =>
          s.boneId && !keptBoneIds.has(s.boneId) ? { ...s, boneId: null } : s,
        );
      const animations = state.project.animations.map((a) => {
        const boneTracks = { ...a.boneTracks };
        for (const rid of removeIds) {
          if (!keptBoneIds.has(rid)) delete boneTracks[rid];
        }
        const spriteTracks = { ...a.spriteTracks };
        for (const sid of spriteIds) delete spriteTracks[sid];
        return { ...a, boneTracks, spriteTracks };
      });
      return {
        ...state,
        ...hist,
        project: { ...state.project, bones, sprites, animations },
        selection: null,
      };
    }
    case "INSERT_BONE_KEY": {
      if (state.playMode === "composition") return state;
      if (state.selection?.kind !== "bone") return state;
      const boneId = state.selection.id;
      const bone = state.project.bones.find((b) => b.id === boneId);
      if (!bone) return state;
      const anim = activeAnim(state.project);
      const transform = sampleBoneTrack(
        anim.boneTracks[bone.id],
        state.time,
        bone.rest,
      );
      return {
        ...state,
        ...pushPast(state),
        project: ensureBoneKey(
          state.project,
          bone.id,
          state.time,
          transform,
          state.defaultCurve,
        ),
      };
    }
    case "ADD_IMAGE": {
      const next = applyImageImport(state.project, state.selection, action);
      return {
        ...state,
        ...pushPast(state),
        project: next.project,
        selection: next.selection,
      };
    }
    case "ADD_IMAGES": {
      if (!action.images.length) return state;
      let project = state.project;
      let selection = state.selection;
      for (const img of action.images) {
        const next = applyImageImport(project, selection, img);
        project = next.project;
        selection = next.selection;
      }
      return {
        ...state,
        ...pushPast(state),
        project,
        selection,
      };
    }
    case "REORDER_SPRITES": {
      const layerSprites = state.project.sprites.filter(
        (s) => s.layerId === action.layerId,
      );
      if (layerSprites.length < 2) return state;
      const byId = new Map(layerSprites.map((s) => [s.id, s]));
      const ordered = action.orderedIds
        .map((id) => byId.get(id))
        .filter((s): s is SpriteSlot => Boolean(s));
      for (const s of layerSprites) {
        if (!ordered.some((x) => x.id === s.id)) ordered.push(s);
      }
      // List is top = front. Assign unique consecutive Z so order is stable.
      const top = Math.max(
        ordered.length - 1,
        ...layerSprites.map((s) => s.zIndex),
      );
      const zById = new Map(ordered.map((s, i) => [s.id, top - i]));
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          sprites: state.project.sprites.map((s) =>
            zById.has(s.id) ? { ...s, zIndex: zById.get(s.id)! } : s,
          ),
        },
      };
    }
    case "SET_ACTIVE_LAYER":
      return {
        ...state,
        project: { ...state.project, activeLayerId: action.id },
      };
    case "ADD_LAYER": {
      const maxOrder = Math.max(0, ...state.project.layers.map((l) => l.order));
      const layer: Layer = {
        id: uid("layer"),
        name: action.name ?? `Слой ${state.project.layers.length + 1}`,
        order: maxOrder + 1,
        visible: true,
        locked: false,
        opacity: 1,
        kind: "content",
      };
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          layers: [...state.project.layers, layer],
          activeLayerId: layer.id,
        },
        leftTab: "layers",
      };
    }
    case "UPDATE_LAYER":
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          layers: state.project.layers.map((l) =>
            l.id === action.id ? { ...l, ...action.patch } : l,
          ),
        },
      };
    case "DELETE_LAYER": {
      if (state.project.layers.length <= 1) return state;
      const fallback =
        state.project.layers.find((l) => l.id !== action.id)?.id ??
        state.project.layers[0].id;
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          layers: state.project.layers.filter((l) => l.id !== action.id),
          activeLayerId:
            state.project.activeLayerId === action.id
              ? fallback
              : state.project.activeLayerId,
          bones: state.project.bones.map((b) =>
            b.layerId === action.id ? { ...b, layerId: fallback } : b,
          ),
          sprites: state.project.sprites.map((s) =>
            s.layerId === action.id ? { ...s, layerId: fallback } : s,
          ),
        },
      };
    }
    case "MOVE_LAYER": {
      const sorted = [...state.project.layers].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((l) => l.id === action.id);
      const swapIdx = idx + action.direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return state;
      const a = sorted[idx];
      const b = sorted[swapIdx];
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          layers: state.project.layers.map((l) => {
            if (l.id === a.id) return { ...l, order: b.order };
            if (l.id === b.id) return { ...l, order: a.order };
            return l;
          }),
        },
      };
    }
    case "SET_COMPOSITION":
      return {
        ...state,
        playMode: "composition",
        project: { ...state.project, activeCompositionId: action.id },
        time: 0,
        playing: false,
        leftTab: "montage",
      };
    case "ADD_COMPOSITION": {
      const id = uid("comp");
      const comp: Composition = {
        id,
        name: `Мультик ${state.project.compositions.length + 1}`,
        clips: [
          {
            id: uid("clip"),
            animationId: state.project.activeAnimationId,
          },
        ],
        loop: true,
        audioClips: [],
      };
      return {
        ...state,
        ...pushPast(state),
        playMode: "composition",
        project: {
          ...state.project,
          compositions: [...state.project.compositions, comp],
          activeCompositionId: id,
        },
        time: 0,
        leftTab: "montage",
      };
    }
    case "RENAME_COMPOSITION":
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          compositions: state.project.compositions.map((c) =>
            c.id === action.id ? { ...c, name: action.name } : c,
          ),
        },
      };
    case "PATCH_COMPOSITION":
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          compositions: state.project.compositions.map((c) =>
            c.id === action.id ? { ...c, ...action.patch } : c,
          ),
        },
      };
    case "ADD_CLIP": {
      const comp = getActiveComposition(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withComp(state.project, {
          ...comp,
          clips: [
            ...comp.clips,
            { id: uid("clip"), animationId: action.animationId },
          ],
        }),
        playMode: "composition",
        leftTab: "montage",
      };
    }
    case "REMOVE_CLIP": {
      const comp = getActiveComposition(state.project);
      if (comp.clips.length <= 1) return state;
      return {
        ...state,
        ...pushPast(state),
        project: withComp(state.project, {
          ...comp,
          clips: comp.clips.filter((c) => c.id !== action.clipId),
        }),
      };
    }
    case "MOVE_CLIP": {
      const comp = getActiveComposition(state.project);
      const idx = comp.clips.findIndex((c) => c.id === action.clipId);
      const swapIdx = idx + action.direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= comp.clips.length) return state;
      const clips = [...comp.clips];
      const tmp = clips[idx];
      clips[idx] = clips[swapIdx];
      clips[swapIdx] = tmp;
      return {
        ...state,
        ...pushPast(state),
        project: withComp(state.project, { ...comp, clips }),
      };
    }
    case "BAKE_COMPOSITION": {
      const comp = getActiveComposition(state.project);
      const baked = bakeComposition(state.project, comp);
      return {
        ...state,
        ...pushPast(state),
        playMode: "animation",
        project: {
          ...state.project,
          animations: [...state.project.animations, baked],
          activeAnimationId: baked.id,
        },
        time: 0,
        playing: false,
      };
    }
    case "UPDATE_CAMERA": {
      const hist = action.recordHistory === false ? {} : pushPast(state);
      return {
        ...state,
        ...hist,
        project: {
          ...state.project,
          camera: { ...state.project.camera, ...action.patch },
        },
      };
    }
    case "SET_CAMERA_POSE": {
      if (state.playMode === "composition") return state;
      const hist = action.recordHistory === false ? {} : pushPast(state);
      if (state.mode === "setup") {
        return {
          ...state,
          ...hist,
          project: {
            ...state.project,
            camera: { ...state.project.camera, ...action.pose },
          },
        };
      }
      const anim = activeAnim(state.project);
      const current = resolveCameraPose(
        state.project,
        anim,
        state.time,
        true,
      );
      const next = { ...current, ...action.pose };
      if (state.autoKey) {
        const keys = upsertCameraKey(
          anim.cameraTrack ?? [],
          cameraKeyFromPose(state.time, next, state.defaultCurve),
        );
        return {
          ...state,
          ...hist,
          project: withAnim(state.project, { ...anim, cameraTrack: keys }),
        };
      }
      const keys = anim.cameraTrack ?? [];
      if (keys.some((k) => Math.abs(k.time - state.time) <= 1)) {
        const nextKeys = upsertCameraKey(
          keys,
          cameraKeyFromPose(state.time, next, state.defaultCurve),
        );
        return {
          ...state,
          ...hist,
          project: withAnim(state.project, { ...anim, cameraTrack: nextKeys }),
        };
      }
      return {
        ...state,
        ...hist,
        project: {
          ...state.project,
          camera: { ...state.project.camera, ...action.pose },
        },
      };
    }
    case "INSERT_CAMERA_KEY": {
      if (state.playMode === "composition") return state;
      const anim = activeAnim(state.project);
      const pose = resolveCameraPose(
        state.project,
        anim,
        state.time,
        state.mode === "animate",
      );
      const keys = upsertCameraKey(
        anim.cameraTrack ?? [],
        cameraKeyFromPose(state.time, pose, state.defaultCurve),
      );
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, { ...anim, cameraTrack: keys }),
        selection: { kind: "camera" },
      };
    }
    case "SET_ASPECT": {
      const preset = ASPECT_PRESETS[action.aspect];
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          camera: {
            ...state.project.camera,
            aspect: action.aspect,
            ...(preset
              ? { width: preset.w, height: preset.h }
              : {}),
          },
        },
      };
    }
    case "ADD_AUDIO_ASSET": {
      let project: Project = {
        ...state.project,
        audioAssets: [...(state.project.audioAssets ?? []), action.asset],
      };
      if (action.placeOnTimeline !== false) {
        const anim = activeAnim(project);
        const clip: AudioClip = {
          id: uid("aclip"),
          assetId: action.asset.id,
          name: action.asset.name,
          startTime: state.time,
          trimIn: 0,
          trimOut: null,
          volume: 1,
          muted: false,
        };
        project = withAnim(project, {
          ...anim,
          audioClips: [...(anim.audioClips ?? []), clip],
        });
      }
      return { ...state, ...pushPast(state), project };
    }
    case "ADD_AUDIO_CLIP": {
      if (action.target === "composition") {
        const comp = getActiveComposition(state.project);
        return {
          ...state,
          ...pushPast(state),
          project: withComp(state.project, {
            ...comp,
            audioClips: [...(comp.audioClips ?? []), action.clip],
          }),
        };
      }
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          audioClips: [...(anim.audioClips ?? []), action.clip],
        }),
      };
    }
    case "UPDATE_AUDIO_CLIP": {
      if (action.target === "composition") {
        const comp = getActiveComposition(state.project);
        return {
          ...state,
          ...pushPast(state),
          project: withComp(state.project, {
            ...comp,
            audioClips: (comp.audioClips ?? []).map((c) =>
              c.id === action.id ? { ...c, ...action.patch } : c,
            ),
          }),
        };
      }
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          audioClips: (anim.audioClips ?? []).map((c) =>
            c.id === action.id ? { ...c, ...action.patch } : c,
          ),
        }),
      };
    }
    case "DELETE_AUDIO_CLIP": {
      if (action.target === "composition") {
        const comp = getActiveComposition(state.project);
        return {
          ...state,
          ...pushPast(state),
          project: withComp(state.project, {
            ...comp,
            audioClips: (comp.audioClips ?? []).filter((c) => c.id !== action.id),
          }),
        };
      }
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          audioClips: (anim.audioClips ?? []).filter((c) => c.id !== action.id),
        }),
      };
    }
    case "ADD_EVENT": {
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          events: [...(anim.events ?? []), action.event].sort(
            (a, b) => a.time - b.time,
          ),
        }),
      };
    }
    case "UPDATE_EVENT": {
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          events: (anim.events ?? [])
            .map((e) => (e.id === action.id ? { ...e, ...action.patch } : e))
            .sort((a, b) => a.time - b.time),
        }),
      };
    }
    case "DELETE_EVENT": {
      const anim = activeAnim(state.project);
      return {
        ...state,
        ...pushPast(state),
        project: withAnim(state.project, {
          ...anim,
          events: (anim.events ?? []).filter((e) => e.id !== action.id),
        }),
      };
    }
    default:
      return state;
  }
}

type StoreApi = {
  state: EditorState;
  dispatch: React.Dispatch<Action>;
  saveLocal: () => void;
  downloadProject: () => void;
  loadProjectFile: (file: File) => Promise<void>;
};

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project));
    } catch {
      /* ignore quota */
    }
  }, [state.project]);

  useEffect(() => {
    if (!state.playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const s = stateRef.current;
      let duration: number;
      let loop: boolean;
      if (s.playMode === "composition") {
        const comp = getActiveComposition(s.project);
        duration = compositionDuration(s.project, comp);
        loop = comp.loop;
      } else {
        const anim = activeAnim(s.project);
        duration = anim.duration;
        loop = anim.loop;
      }
      let next = s.time + dt;
      if (next > duration) {
        next = loop ? next % duration : duration;
        if (!loop) {
          dispatch({ type: "SET_PLAYING", playing: false });
          dispatch({ type: "SET_TIME", time: duration });
          return;
        }
      }
      dispatch({ type: "SET_TIME", time: next });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.playing]);

  const saveLocal = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current.project));
  }, []);

  const downloadProject = useCallback(() => {
    const blob = new Blob([JSON.stringify(stateRef.current.project, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${stateRef.current.project.name || "bonetoon"}.bonetoon.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const loadProjectFile = useCallback(async (file: File) => {
    const text = await file.text();
    const parsed = migrateProject(JSON.parse(text));
    dispatch({ type: "SET_PROJECT", project: parsed });
  }, []);

  const api = useMemo(
    () => ({ state, dispatch, saveLocal, downloadProject, loadProjectFile }),
    [state, saveLocal, downloadProject, loadProjectFile],
  );

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}

export function useActiveAnimation(): Animation {
  const { state } = useStore();
  return activeAnim(state.project);
}

/** Pose used for viewport/export: single clip or resolved montage time. */
export function usePlaybackPose(): {
  animation: Animation;
  time: number;
  useAnimation: boolean;
  duration: number;
  clipLabel: string | null;
} {
  const { state } = useStore();
  const anim = activeAnim(state.project);
  if (state.playMode === "composition") {
    const comp = getActiveComposition(state.project);
    const resolved = resolveCompositionTime(state.project, comp, state.time);
    return {
      animation: resolved?.animation ?? anim,
      time: resolved?.localTime ?? 0,
      useAnimation: true,
      duration: compositionDuration(state.project, comp),
      clipLabel: resolved?.animation.name ?? null,
    };
  }
  return {
    animation: anim,
    time: state.time,
    useAnimation: state.mode === "animate",
    duration: anim.duration,
    clipLabel: null,
  };
}
