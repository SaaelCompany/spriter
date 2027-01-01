import { useEffect } from "react";
import { useStore } from "../store";

export function Shortcuts() {
  const { state, dispatch, downloadProject } = useStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "REDO" : "UNDO" });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ type: "REDO" });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        downloadProject();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        dispatch({ type: "SELECT_ALL" });
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        dispatch({ type: "SET_PLAYING", playing: !state.playing });
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        dispatch({ type: "DELETE_SELECTION" });
        return;
      }

      switch (e.key.toLowerCase()) {
        case "s":
          dispatch({ type: "SET_TOOL", tool: "select" });
          break;
        case "m":
          dispatch({ type: "SET_TOOL", tool: "marquee" });
          break;
        case "r":
          dispatch({ type: "SET_TOOL", tool: "rotate" });
          break;
        case "t":
          dispatch({ type: "SET_TOOL", tool: "scale" });
          break;
        case "b":
          dispatch({ type: "SET_TOOL", tool: "addBone" });
          break;
        case "h":
          dispatch({ type: "SET_TOOL", tool: "pan" });
          break;
        case "i":
          dispatch({ type: "SET_TOOL", tool: "ik" });
          break;
        case "a":
          dispatch({ type: "TOGGLE", key: "autoKey" });
          break;
        case "o":
          dispatch({ type: "TOGGLE", key: "onionSkin" });
          break;
        case "g":
          dispatch({ type: "TOGGLE", key: "showGrid" });
          break;
        case "c":
          if (e.shiftKey) {
            dispatch({ type: "TOGGLE", key: "cameraCrop" });
          } else {
            dispatch({ type: "SELECT", selection: { kind: "camera" } });
          }
          break;
        case "1":
          dispatch({ type: "SET_VIEW", zoom: 1, panX: 0, panY: 0 });
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch, downloadProject, state.playing]);

  return null;
}
