import { useReducer, useEffect, useRef, useCallback } from "react";
import { reducer, initialProjectState, Action } from "@/spriter/reducer";
import { ProjectState } from "@/spriter/types";
import { getInterpolatedBones } from "@/spriter/interpolation";
import { saveProject } from "@/spriter/fileio";
import MenuBar from "@/components/MenuBar";
import Toolbar from "@/components/Toolbar";
import HierarchyPanel from "@/components/HierarchyPanel";
import PropertiesPanel from "@/components/PropertiesPanel";
import Viewport from "@/components/Viewport";
import Timeline from "@/components/Timeline";
import ExportModal from "@/components/ExportModal";

const MAX_HISTORY = 50;

function useHistoryReducer() {
  const [state, dispatch] = useReducer(reducer, initialProjectState);
  const past = useRef<ProjectState[]>([]);
  const future = useRef<ProjectState[]>([]);
  const prevState = useRef<ProjectState>(state);
  const skipHistory = useRef(false);

  const wrappedDispatch = useCallback((action: Action) => {
    const mutating = new Set([
      "ADD_BONE","DELETE_BONE","UPDATE_BONE","RENAME_BONE",
      "ADD_SLOT","DELETE_SLOT","UPDATE_SLOT","REORDER_SLOTS",
      "ADD_ANIMATION","DELETE_ANIMATION","UPDATE_ANIMATION",
      "ADD_KEYFRAME","DELETE_KEYFRAME","UPDATE_KEYFRAME_CURVE","UPDATE_KEYFRAME_TRANSFORM",
      "UPDATE_BACKGROUND","LOAD_PROJECT",
    ]);
    if (!skipHistory.current && mutating.has(action.type)) {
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
  stateRef.current = state;

  // Playback loop. Read the latest frame from a ref so each tick advances
  // from the frame that was just committed, not the frame captured when Play started.
  useEffect(() => {
    if (!state.isPlaying) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const step = (timestamp: number) => {
      const current = stateRef.current;
      const anim = current.entity.animations.find(a => a.id === current.activeAnimationId);
      if (!anim || !current.isPlaying) return;

      const dt = Math.min(timestamp - lastTimeRef.current, 100);
      lastTimeRef.current = timestamp;
      const framesElapsed = dt / (1000 / Math.max(1, anim.fps));
      let nextFrame = current.currentFrame + framesElapsed;
      if (nextFrame > anim.length) {
        if (anim.loop) {
          nextFrame = anim.length > 0 ? nextFrame % anim.length : 0;
        } else {
          dispatch({ type: "SET_FRAME", payload: anim.length });
          dispatch({ type: "SET_PLAYING", payload: false });
          return;
        }
      }
      dispatch({ type: "SET_FRAME", payload: nextFrame });
      rafRef.current = requestAnimationFrame(step);
    };

    lastTimeRef.current = performance.now();
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [state.isPlaying, state.activeAnimationId, dispatch]);

  // Global keyboard shortcuts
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
        case " ": e.preventDefault(); dispatch({ type: "SET_PLAYING", payload: !state.isPlaying }); break;
        case "Delete": case "Backspace":
          if (state.selectedBoneId) dispatch({ type: "DELETE_BONE", payload: state.selectedBoneId });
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
  }, [state, dispatch, undo, redo]);

  const handleAddKeyframe = useCallback((boneId: string) => {
    const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
    if (!anim) return;
    const displayBones = getInterpolatedBones(state.entity.bones, anim, state.currentFrame);
    const bone = displayBones.find(b => b.id === boneId);
    if (!bone) return;
    dispatch({
      type: "ADD_KEYFRAME",
      payload: {
        boneId,
        frame: Math.round(state.currentFrame),
        transform: { x: bone.x, y: bone.y, rotation: bone.rotation, scaleX: bone.scaleX, scaleY: bone.scaleY, alpha: bone.alpha, length: bone.length }
      }
    });
  }, [state, dispatch]);

  return (
    <div className="app-root" data-testid="app-root">
      <MenuBar state={state} dispatch={dispatch} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} />
      <Toolbar state={state} dispatch={dispatch} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} />
      <div className="app-body">
        <HierarchyPanel state={state} dispatch={dispatch} />
        <Viewport state={state} dispatch={dispatch} />
        <PropertiesPanel state={state} dispatch={dispatch} />
      </div>
      <Timeline state={state} dispatch={dispatch} onAddKeyframe={handleAddKeyframe} />

      {state.showExportModal && (
        <ExportModal
          state={state}
          onClose={() => dispatch({ type: "SHOW_EXPORT_MODAL", payload: false })}
        />
      )}
    </div>
  );
}
