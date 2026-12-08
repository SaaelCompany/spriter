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
import { sampleBoneTrack, upsertKey } from "./engine/interpolate";
import { uid } from "./engine/math";
import { createSampleProject } from "./engine/sample";
import type {
  Animation,
  Bone,
  BoneKeyframe,
  CurveType,
  EditMode,
  Project,
  Selection,
  SpriteSlot,
  Tool,
  Transform,
} from "./types";

const STORAGE_KEY = "bonetoon-project-v3";

export type EditorState = {
  project: Project;
  selection: Selection;
  tool: Tool;
  mode: EditMode;
  time: number;
  playing: boolean;
  autoKey: boolean;
  onionSkin: boolean;
  showGrid: boolean;
  showBones: boolean;
  showCamera: boolean;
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
  | { type: "SET_TOOL"; tool: Tool }
  | { type: "SET_MODE"; mode: EditMode }
  | { type: "SET_TIME"; time: number }
  | { type: "SET_PLAYING"; playing: boolean }
  | { type: "TOGGLE"; key: "autoKey" | "onionSkin" | "showGrid" | "showBones" | "showCamera" | "snap" }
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
  | { type: "ADD_IMAGE"; name: string; dataUrl: string; width: number; height: number; spriteId?: string }
  | { type: "RENAME_PROJECT"; name: string }
  | { type: "PUSH_HISTORY" };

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

function initialState(): EditorState {
  let project = createSampleProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Project;
      if (parsed?.version === 1 && Array.isArray(parsed.bones)) project = parsed;
    }
  } catch {
    /* ignore */
  }
  return {
    project,
    selection: null,
    tool: "select",
    mode: "animate",
    time: 0,
    playing: false,
    autoKey: true,
    onionSkin: true,
    showGrid: true,
    showBones: true,
    showCamera: true,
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
        project: action.project,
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
    case "SET_TOOL":
      return { ...state, tool: action.tool };
    case "SET_MODE":
      return { ...state, mode: action.mode, playing: false };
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
      };
      return {
        ...state,
        ...pushPast(state),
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
      const hist =
        action.recordHistory === false ? {} : pushPast(state);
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
      const hist =
        action.recordHistory === false ? {} : pushPast(state);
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
    case "PATCH_ANIMATION": {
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
    }
    case "ADD_BONE": {
      const dx = action.tipX - action.x;
      const dy = action.tipY - action.y;
      const length = Math.max(12, Math.hypot(dx, dy));
      const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
      const parent = action.parentId
        ? state.project.bones.find((b) => b.id === action.parentId)
        : null;
      let localX = action.x;
      let localY = action.y;
      let localRot = rotation;
      if (parent) {
        // Approximate: store world-ish offset; refine via parent world would be better in UI
        localX = length > 0 ? parent.length : 0;
        localY = 0;
        localRot = rotation;
      }
      const bone: Bone = {
        id: uid("bone"),
        name: `Кость ${state.project.bones.length + 1}`,
        parentId: action.parentId,
        length,
        color: "#d4a574",
        rest: {
          x: parent ? parent.length : localX,
          y: parent ? 0 : localY,
          rotation: localRot,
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
      if (!state.selection) return state;
      const hist = pushPast(state);
      if (state.selection.kind === "bone") {
        const id = state.selection.id;
        const bone = state.project.bones.find((b) => b.id === id);
        if (!bone || bone.parentId === null && state.project.bones.length === 1) return state;
        const removeIds = new Set<string>([id]);
        const queue = [id];
        while (queue.length) {
          const cur = queue.pop()!;
          for (const b of state.project.bones) {
            if (b.parentId === cur && !removeIds.has(b.id)) {
              removeIds.add(b.id);
              queue.push(b.id);
            }
          }
        }
        const bones = state.project.bones.filter((b) => !removeIds.has(b.id));
        const sprites = state.project.sprites.map((s) =>
          s.boneId && removeIds.has(s.boneId) ? { ...s, boneId: null } : s,
        );
        const animations = state.project.animations.map((a) => {
          const boneTracks = { ...a.boneTracks };
          for (const rid of removeIds) delete boneTracks[rid];
          return { ...a, boneTracks };
        });
        return {
          ...state,
          ...hist,
          project: { ...state.project, bones, sprites, animations },
          selection: null,
        };
      }
      const sid = state.selection.id;
      return {
        ...state,
        ...hist,
        project: {
          ...state.project,
          sprites: state.project.sprites.filter((s) => s.id !== sid),
          animations: state.project.animations.map((a) => {
            const spriteTracks = { ...a.spriteTracks };
            delete spriteTracks[sid];
            return { ...a, spriteTracks };
          }),
        },
        selection: null,
      };
    }
    case "INSERT_BONE_KEY": {
      if (state.selection?.kind !== "bone") return state;
      const bone = state.project.bones.find((b) => b.id === state.selection!.id);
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
      const image = {
        id: uid("img"),
        name: action.name,
        dataUrl: action.dataUrl,
        width: action.width,
        height: action.height,
      };
      let sprites = state.project.sprites;
      let selection = state.selection;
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
      } else {
        const boneId = state.selection?.kind === "bone" ? state.selection.id : null;
        const spr: SpriteSlot = {
          id: uid("spr"),
          name: action.name,
          boneId,
          imageId: image.id,
          fill: "#cccccc",
          width: action.width,
          height: action.height,
          pivotX: 0.5,
          pivotY: 0.5,
          local: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
          zIndex: sprites.length,
          visible: true,
        };
        sprites = [...sprites, spr];
        selection = { kind: "sprite", id: spr.id };
      }
      return {
        ...state,
        ...pushPast(state),
        project: {
          ...state.project,
          images: [...state.project.images, image],
          sprites,
        },
        selection,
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
      const anim = activeAnim(stateRef.current.project);
      const duration = anim.duration;
      let next = stateRef.current.time + dt;
      if (next > duration) {
        next = anim.loop ? next % duration : duration;
        if (!anim.loop) {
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
    const parsed = JSON.parse(text) as Project;
    if (parsed.version !== 1) throw new Error("Неподдерживаемый формат");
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
