import { useRef } from "react";
import { ProjectState } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { saveProject } from "@/spriter/fileio";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onNew: () => void;
  onOpen: () => void;
  onCopyKeys: () => void;
  onPasteKeys: () => void;
  onImportImages: () => void;
}

export default function MenuBar({ state, dispatch, onUndo, onRedo, canUndo, canRedo, onNew, onOpen, onCopyKeys, onPasteKeys, onImportImages }: Props) {
  const bgImageInputRef = useRef<HTMLInputElement>(null);

  const handleBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const result = ev.target?.result as string;
      dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "image", image: result } });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  type MenuItem =
    | { label: string; shortcut?: string; action: () => void; separator?: false }
    | { separator: true; label?: never };

  const menus: { label: string; items: MenuItem[] }[] = [
    {
      label: "File",
      items: [
        { label: "New Project", shortcut: "Ctrl+N", action: onNew },
        { label: "Open Project...", shortcut: "Ctrl+O", action: onOpen },
        { label: "Save Project", shortcut: "Ctrl+S", action: () => saveProject(state) },
        { label: "Import Images...", action: onImportImages },
        { separator: true },
        { label: "Export PNG / GIF / MP4 / WebM...", shortcut: "Ctrl+E", action: () => dispatch({ type: "SHOW_EXPORT_MODAL", payload: true }) },
      ]
    },
    {
      label: "Edit",
      items: [
        { label: "Undo", shortcut: "Ctrl+Z", action: onUndo },
        { label: "Redo", shortcut: "Ctrl+Y", action: onRedo },
        { label: "Copy Keys", shortcut: "Ctrl+C", action: onCopyKeys },
        { label: "Paste Keys", shortcut: "Ctrl+V", action: onPasteKeys },
        { separator: true },
        { label: "Add Bone", shortcut: "B", action: () => dispatch({ type: "SET_TOOL", payload: "add_bone" }) },
        { label: "Delete Selected", shortcut: "Del", action: () => {
          if (state.selectedBoneId) dispatch({ type: "DELETE_BONE", payload: state.selectedBoneId });
          if (state.selectedSlotId) dispatch({ type: "DELETE_SLOT", payload: state.selectedSlotId });
        }},
      ]
    },
    {
      label: "View",
      items: [
        { label: state.showGrid ? "Hide Grid" : "Show Grid", shortcut: "G", action: () => dispatch({ type: "TOGGLE_GRID" }) },
        { label: state.snap ? "Disable Snapping" : "Enable Snapping", shortcut: "X", action: () => dispatch({ type: "TOGGLE_SNAP" }) },
        { label: state.camera.visible ? "Hide Camera Frame" : "Show Camera Frame", shortcut: "C", action: () => dispatch({ type: "TOGGLE_CAMERA_VISIBLE" }) },
        { label: state.showBones ? "Hide Bones" : "Show Bones", shortcut: "V", action: () => dispatch({ type: "TOGGLE_BONES" }) },
        { separator: true },
        { label: "Reset Zoom", shortcut: "1", action: () => dispatch({ type: "UPDATE_VIEWPORT", payload: { zoom: 1, panX: 0, panY: 0 } }) },
        { label: "Fit Camera in View", shortcut: "F", action: () => {
          dispatch({ type: "UPDATE_VIEWPORT", payload: { zoom: 1, panX: -state.camera.x, panY: -state.camera.y } });
        }},
      ]
    },
    {
      label: "Background",
      items: [
        { label: "Transparent", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "transparent" } }) },
        { label: "Solid Color...", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "color" } }) },
        { label: "Gradient...", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "gradient" } }) },
        { label: "Import Image...", action: () => bgImageInputRef.current?.click() },
        { separator: true },
        { label: "Dark (default)", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "color", color: "#1a1a2e" } }) },
        { label: "Dark Blue", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "gradient", color: "#0a0a1e", color2: "#1a1040" } }) },
        { label: "Dark Red", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "gradient", color: "#1e0a0a", color2: "#3a1010" } }) },
        { label: "Studio Grey", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "color", color: "#3c3c3c" } }) },
        { label: "White", action: () => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "color", color: "#ffffff" } }) },
      ]
    },
    {
      label: "Animation",
      items: [
        { label: "New Animation", action: () => dispatch({ type: "ADD_ANIMATION" }) },
        { label: "Delete Animation", action: () => dispatch({ type: "DELETE_ANIMATION", payload: state.activeAnimationId }) },
        { label: "New Scene", action: () => dispatch({ type: "ADD_SCENE" }) },
        { label: state.playMode === "scene" ? "Edit Animation" : "Play Scene", action: () => dispatch({ type: "SET_PLAY_MODE", payload: state.playMode === "scene" ? "animation" : "scene" }) },
      ]
    },
    {
      label: "Help",
      items: [
        { label: "Keyboard Shortcuts", action: () => alert(
          "Tools:\n  S: Select  R: Rotate  T: Scale  B: Add Bone  H: Pan  I: IK\n\n" +
          "Playback:\n  Space: Play/Pause\n\n" +
          "Edit:\n  Del: Delete  Ctrl+Z: Undo  Ctrl+Y: Redo  Ctrl+S: Save\n\n" +
          "View:\n  F: Fit Camera  1: Reset Zoom  G: Grid  C: Camera  X: Snap  V: Bones\n\n" +
          "Export:\n  Ctrl+E: Export Dialog (PNG / GIF / MP4 / WebM / PNG sequence)"
        )},
      ]
    },
  ];

  return (
    <div className="menubar" data-testid="menu-bar">
      <span className="menubar-brand">Spriter Pro</span>
      {menus.map((menu) => (
        <div key={menu.label} className="menu-root">
          <button className="menu-btn" data-testid={`menu-${menu.label.toLowerCase()}`}>
            {menu.label}
          </button>
          <div className="menu-dropdown">
            {menu.items.map((item, i) =>
              item.separator ? (
                <div key={i} className="menu-separator" />
              ) : (
                <button
                  key={i}
                  className="menu-item"
                  onClick={item.action}
                  data-testid={`menuitem-${item.label.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")}`}
                >
                  <span>{item.label}</span>
                  {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                </button>
              )
            )}
          </div>
        </div>
      ))}
      <input ref={bgImageInputRef} type="file" accept="image/*" onChange={handleBgImage} style={{ display: "none" }} />
    </div>
  );
}
