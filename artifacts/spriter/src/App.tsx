import { useReducer, useEffect, useRef, useCallback, useState } from "react";
import { reducer, initialProjectState, Action } from "@/spriter/reducer";
import { ProjectState } from "@/spriter/types";
import { getInterpolatedBones, getInterpolatedSprites, getInterpolatedCamera, spriteTransformOf, cameraTransformOf } from "@/spriter/interpolation";
import { saveProject, loadProject } from "@/spriter/fileio";
import { resolveView } from "@/spriter/resolve";
import { loadAutosave, saveAutosave, clearAutosave } from "@/spriter/autosave";
import { startAudioPlayback, stopAudioPlayback } from "@/spriter/audio";
import { importSpriteFiles } from "@/spriter/spriteImport";
import { getKeyClipboard, setKeyClipboard } from "@/spriter/keyClipboard";
import MenuBar from "@/components/MenuBar";
import Toolbar from "@/components/Toolbar";
import HierarchyPanel from "@/components/HierarchyPanel";
import PropertiesPanel from "@/components/PropertiesPanel";
import Viewport from "@/components/Viewport";
import Timeline from "@/components/Timeline";
import ExportModal from "@/components/ExportModal";

const MAX_HISTORY = 50;

const MUTATING = new Set([
  "ADD_BONE","DELETE_BONE","UPDATE_BONE","RENAME_BONE","REPARENT_BONE",
  "ADD_SLOT","DELETE_SLOT","UPDATE_SLOT","REORDER_SLOTS",
  "ADD_ANIMATION","DELETE_ANIMATION","UPDATE_ANIMATION",
  "ADD_KEYFRAME","DELETE_KEYFRAME","UPDATE_KEYFRAME_CURVE","UPDATE_KEYFRAME_TRANSFORM",
  "ADD_SPRITE_KEYFRAME","DELETE_SPRITE_KEYFRAME","ADD_CAMERA_KEY","DELETE_CAMERA_KEY",
  "MOVE_KEY","UPDATE_KEY_CURVE","PASTE_KEYS",
  "UPDATE_BACKGROUND","UPDATE_CAMERA","LOAD_PROJECT",
  "ADD_SCENE","DELETE_SCENE","UPDATE_SCENE","ADD_SCENE_CLIP","UPDATE_SCENE_CLIP","DELETE_SCENE_CLIP",
  "ADD_AUDIO_ASSET","DELETE_AUDIO_ASSET","ADD_AUDIO_CLIP","UPDATE_AUDIO_CLIP","DELETE_AUDIO_CLIP",
  "ADD_EVENT","DELETE_EVENT","UPDATE_MOUTH",
]);

function useHistoryReducer() {
  const [state, dispatch] = useReducer(reducer, initialProjectState);
  const past = useRef<ProjectState[]>([]);
  const future = useRef<ProjectState[]>([]);
  const prevState = useRef<ProjectState>(state);
  const skipHistory = useRef(false);

  const wrappedDispatch = useCallback((action: Action) => {
    if (!skipHistory.current && MUTATING.has(action.type)) {
      past.current = [...past.current.slice(-MAX_HISTORY), prevState.current];
      future.current = [];
    }
    dispatch(action);
  }, []);

  useEffect(() => { prevState.current = state; });

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    const previous = past.current[past.current.length - 1];
    past.current = past.current.slice(0, -1);
    future.current = [prevState.current, ...future.current];
    skipHistory.current = true;
    dispatch({ type: "SET_STATE", payload: previous });
    skipHistory.current = false;
  }, []);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    const next = future.current[0];
    future.current = future.current.slice(1);
    past.current = [...past.current, prevState.current];
    skipHistory.current = true;
    dispatch({ type: "SET_STATE", payload: next });
    skipHistory.current = false;
  }, []);

  return { state, dispatch: wrappedDispatch, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

export default function App() {
  const { state, dispatch, undo, redo, canUndo, canRedo } = useHistoryReducer();
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const stateRef = useRef(state);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageImportRef = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const [autosaveReady, setAutosaveReady] = useState(false);
  const [autosaveLabel, setAutosaveLabel] = useState("Autosave ready");
  stateRef.current = state;

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    loadAutosave().then(project => {
      if (project?.entity?.animations?.length) {
        dispatch({ type: "LOAD_PROJECT", payload: project });
        setAutosaveLabel("Restored autosave");
      }
      setAutosaveReady(true);
    }).catch(() => {
      setAutosaveLabel("Autosave unavailable");
      setAutosaveReady(true);
    });
  }, [dispatch]);

  useEffect(() => {
    if (!autosaveReady) return;
    const timer = window.setTimeout(() => {
      saveAutosave(state).then(() => setAutosaveLabel("Autosaved")).catch(() => setAutosaveLabel("Autosave failed"));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [state, autosaveReady]);

  useEffect(() => {
    if (!state.isPlaying) {
      cancelAnimationFrame(rafRef.current);
      stopAudioPlayback();
      return;
    }
    startAudioPlayback(state).catch(() => undefined);

    const step = (timestamp: number) => {
      const current = stateRef.current;
      const view = resolveView(current);
      if (!current.isPlaying) return;

      const dt = Math.min(timestamp - lastTimeRef.current, 100);
      lastTimeRef.current = timestamp;
      const framesElapsed = dt / (1000 / Math.max(1, view.fps));
      let nextFrame = current.currentFrame + framesElapsed;
      if (nextFrame > view.length) {
        if (current.playMode !== "scene" && view.loop) {
          nextFrame = view.length > 0 ? nextFrame % view.length : 0;
        } else {
          dispatch({ type: "SET_FRAME", payload: view.length });
          dispatch({ type: "SET_PLAYING", payload: false });
          return;
        }
      }
      dispatch({ type: "SET_FRAME", payload: nextFrame });
      rafRef.current = requestAnimationFrame(step);
    };

    lastTimeRef.current = performance.now();
    rafRef.current = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafRef.current);
      stopAudioPlayback();
    };
  }, [state.isPlaying, state.activeAnimationId, state.playMode, state.activeSceneId, dispatch]);

  const openProject = useCallback(async (file: File) => {
    try {
      const project = await loadProject(file);
      dispatch({ type: "LOAD_PROJECT", payload: project });
    } catch {
      alert("Failed to load project file.");
    }
  }, [dispatch]);

  const newProject = useCallback(() => {
    clearAutosave().catch(() => undefined);
    dispatch({ type: "LOAD_PROJECT", payload: { ...initialProjectState, entity: { ...initialProjectState.entity, id: `entity-${Date.now()}` } } });
  }, [dispatch]);

  const copyKeys = useCallback(() => {
    const view = resolveView(state);
    const anim = view.anim;
    if (!anim) return;
    const frame = Math.round(view.frame);
    if (state.selectedKey) {
      const key = state.selectedKey;
      if (key.kind === "bone") {
        const found = anim.boneTimelines.find(t => t.boneId === key.id)?.keys.find(k => k.time === key.time);
        if (found) setKeyClipboard({ bones: [{ boneId: key.id, key: found }], sprites: [], camera: null, events: [] });
      } else if (key.kind === "sprite") {
        const found = anim.spriteTimelines.find(t => t.slotId === key.id)?.keys.find(k => k.time === key.time);
        if (found) setKeyClipboard({ bones: [], sprites: [{ slotId: key.id, key: found }], camera: null, events: [] });
      } else if (key.kind === "camera") {
        setKeyClipboard({ bones: [], sprites: [], camera: anim.cameraKeys.find(k => k.time === key.time) ?? null, events: [] });
      }
      return;
    }
    setKeyClipboard({
      bones: anim.boneTimelines.flatMap(t => t.keys.filter(k => k.time === frame).map(key => ({ boneId: t.boneId, key }))),
      sprites: anim.spriteTimelines.flatMap(t => t.keys.filter(k => k.time === frame).map(key => ({ slotId: t.slotId, key }))),
      camera: anim.cameraKeys.find(k => k.time === frame) ?? null,
      events: anim.events.filter(event => event.time === frame),
    });
  }, [state]);

  const pasteKeys = useCallback(() => {
    const clip = getKeyClipboard();
    if (!clip) return;
    dispatch({ type: "PASTE_KEYS", payload: { frame: Math.round(resolveView(state).frame), ...clip } });
  }, [state, dispatch]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = ["INPUT","TEXTAREA","SELECT"].includes(target.tagName);
      if (inInput) return;

      if (e.ctrlKey || e.metaKey) {
        if (e.key === "z") { e.preventDefault(); undo(); return; }
        if (e.key === "y") { e.preventDefault(); redo(); return; }
        if (e.key === "s") { e.preventDefault(); saveProject(state); return; }
        if (e.key === "e") { e.preventDefault(); dispatch({ type: "SHOW_EXPORT_MODAL", payload: true }); return; }
        if (e.key === "n") { e.preventDefault(); newProject(); return; }
        if (e.key === "o") { e.preventDefault(); fileInputRef.current?.click(); return; }
        if (e.key === "c") { e.preventDefault(); copyKeys(); return; }
        if (e.key === "v") { e.preventDefault(); pasteKeys(); return; }
        return;
      }

      switch (e.key) {
        case "s": case "S": dispatch({ type: "SET_TOOL", payload: "select" }); break;
        case "r": case "R": dispatch({ type: "SET_TOOL", payload: "rotate" }); break;
        case "t": case "T": dispatch({ type: "SET_TOOL", payload: "scale" }); break;
        case "b": case "B": dispatch({ type: "SET_TOOL", payload: "add_bone" }); break;
        case "h": case "H": dispatch({ type: "SET_TOOL", payload: "pan" }); break;
        case "i": case "I": dispatch({ type: "SET_TOOL", payload: "ik" }); break;
        case "a": case "A": dispatch({ type: "TOGGLE_AUTO_KEY" }); break;
        case "o": case "O": dispatch({ type: "TOGGLE_ONION_SKIN" }); break;
        case "g": case "G": dispatch({ type: "TOGGLE_GRID" }); break;
        case "c": case "C": dispatch({ type: "TOGGLE_CAMERA_VISIBLE" }); break;
        case "x": case "X": dispatch({ type: "TOGGLE_SNAP" }); break;
        case "v": case "V": dispatch({ type: "TOGGLE_BONES" }); break;
        case " ": e.preventDefault(); dispatch({ type: "SET_PLAYING", payload: !state.isPlaying }); break;
        case "Delete": case "Backspace":
          if (state.selectedKey?.kind === "bone") dispatch({ type: "DELETE_KEYFRAME", payload: { boneId: state.selectedKey.id, time: state.selectedKey.time } });
          else if (state.selectedKey?.kind === "sprite") dispatch({ type: "DELETE_SPRITE_KEYFRAME", payload: { slotId: state.selectedKey.id, time: state.selectedKey.time } });
          else if (state.selectedKey?.kind === "camera") dispatch({ type: "DELETE_CAMERA_KEY", payload: { time: state.selectedKey.time } });
          else if (state.selectedKey?.kind === "event") dispatch({ type: "DELETE_EVENT", payload: state.selectedKey.id });
          else if (state.selectedBoneId) dispatch({ type: "DELETE_BONE", payload: state.selectedBoneId });
          else if (state.selectedSlotId) dispatch({ type: "DELETE_SLOT", payload: state.selectedSlotId });
          break;
        case "f": case "F":
          dispatch({ type: "UPDATE_VIEWPORT", payload: { zoom: 1, panX: -state.camera.x, panY: -state.camera.y } });
          break;
        case "1":
          dispatch({ type: "UPDATE_VIEWPORT", payload: { zoom: 1, panX: 0, panY: 0 } });
          break;
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [state, dispatch, undo, redo, newProject, copyKeys, pasteKeys]);

  const handleAddKeyframe = useCallback((boneId: string) => {
    const view = resolveView(state);
    if (!view.anim) return;
    const displayBones = getInterpolatedBones(state.entity.bones, view.anim, view.frame);
    const bone = displayBones.find(b => b.id === boneId);
    if (!bone) return;
    dispatch({
      type: "ADD_KEYFRAME",
      payload: {
        boneId,
        frame: Math.round(view.frame),
        transform: { x: bone.x, y: bone.y, rotation: bone.rotation, scaleX: bone.scaleX, scaleY: bone.scaleY, alpha: bone.alpha, length: bone.length },
      },
    });
  }, [state, dispatch]);

  return (
    <div className="app-root" data-testid="app-root">
      <MenuBar
        state={state}
        dispatch={dispatch}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        onNew={newProject}
        onOpen={() => fileInputRef.current?.click()}
        onCopyKeys={copyKeys}
        onPasteKeys={pasteKeys}
        onImportImages={() => imageImportRef.current?.click()}
      />
      <Toolbar
        state={state}
        dispatch={dispatch}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        autosaveLabel={autosaveLabel}
      />
      <div className="app-body">
        <HierarchyPanel state={state} dispatch={dispatch} />
        <Viewport state={state} dispatch={dispatch} />
        <PropertiesPanel state={state} dispatch={dispatch} />
      </div>
      <Timeline state={state} dispatch={dispatch} onAddKeyframe={handleAddKeyframe} />
      <input
        ref={imageImportRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: "none" }}
        data-testid="input-import-images"
        onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length === 0) return;
          void importSpriteFiles(files, state, dispatch, { boneId: state.selectedBoneId ?? null });
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) openProject(file);
          e.target.value = "";
        }}
      />

      {state.showExportModal && (
        <ExportModal
          state={state}
          onClose={() => dispatch({ type: "SHOW_EXPORT_MODAL", payload: false })}
        />
      )}
    </div>
  );
}
