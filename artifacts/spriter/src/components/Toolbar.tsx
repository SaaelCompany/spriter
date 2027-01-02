import { MousePointer2, RotateCcw, Maximize2, Bone, Hand, Undo2, Redo2, Grid3X3, Magnet, Workflow, Camera, Download, Dot, Layers, EyeOff } from "lucide-react";
import { ProjectState } from "@/spriter/types";
import { Action } from "@/spriter/reducer";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  autosaveLabel: string;
}

const TOOLS: { id: ProjectState["tool"]; icon: React.ReactNode; label: string }[] = [
  { id: "select",   icon: <MousePointer2 size={16} />, label: "Select (S)" },
  { id: "rotate",   icon: <RotateCcw size={16} />,    label: "Rotate (R)" },
  { id: "scale",    icon: <Maximize2 size={16} />,    label: "Scale (T)" },
  { id: "add_bone", icon: <Bone size={16} />,         label: "Add Bone (B)" },
  { id: "pan",      icon: <Hand size={16} />,         label: "Pan (H)" },
  { id: "ik",       icon: <Workflow size={16} />,     label: "IK Drag (I)" },
];

export default function Toolbar({ state, dispatch, onUndo, onRedo, canUndo, canRedo, autosaveLabel }: Props) {
  return (
    <div className="toolbar" data-testid="toolbar">
      {TOOLS.map(tool => (
        <button
          key={tool.id}
          className={`tool-btn${state.tool === tool.id ? " active" : ""}`}
          onClick={() => dispatch({ type: "SET_TOOL", payload: tool.id })}
          title={tool.label}
          data-testid={`tool-${tool.id}`}
        >
          {tool.icon}
        </button>
      ))}

      <div className="toolbar-sep" />

      <button className={`tool-btn${!canUndo ? " disabled" : ""}`} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" data-testid="btn-undo">
        <Undo2 size={16} />
      </button>
      <button className={`tool-btn${!canRedo ? " disabled" : ""}`} onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)" data-testid="btn-redo">
        <Redo2 size={16} />
      </button>

      <div className="toolbar-sep" />

      <button
        className={`tool-btn${state.autoKey ? " autokey-active" : ""}`}
        onClick={() => dispatch({ type: "TOGGLE_AUTO_KEY" })}
        title="Auto-Key: automatically create keyframes when moving bones (A)"
        data-testid="btn-autokey"
        style={{ minWidth: 36, gap: 2, padding: "0 5px", fontSize: 10, fontWeight: 600 }}
      >
        <Dot size={14} style={{ color: state.autoKey ? "#ff4444" : undefined }} />
        KEY
      </button>

      <div className="toolbar-sep" />

      <button className={`tool-btn${state.showGrid ? " active" : ""}`} onClick={() => dispatch({ type: "TOGGLE_GRID" })} title="Toggle Grid (G)" data-testid="btn-grid">
        <Grid3X3 size={16} />
      </button>
      <button className={`tool-btn${state.snap ? " active" : ""}`} onClick={() => dispatch({ type: "TOGGLE_SNAP" })} title="Toggle Snap (X)" data-testid="btn-snap">
        <Magnet size={16} />
      </button>
      <button className={`tool-btn${state.camera.visible ? " active" : ""}`} onClick={() => dispatch({ type: "TOGGLE_CAMERA_VISIBLE" })} title="Toggle Camera Frame (C)" data-testid="btn-camera">
        <Camera size={16} />
      </button>
      <button className={`tool-btn${state.showBones ? " active" : ""}`} onClick={() => dispatch({ type: "TOGGLE_BONES" })} title="Show or hide bones (V)" data-testid="btn-bones">
        <EyeOff size={16} />
      </button>

      <button
        className={`tool-btn${state.onionSkin.enabled ? " active" : ""}`}
        onClick={() => dispatch({ type: "TOGGLE_ONION_SKIN" })}
        title="Onion Skin — show ghost frames before/after (O)"
        data-testid="btn-onion"
      >
        <Layers size={16} />
      </button>

      <div className="toolbar-sep" />

      <button
        className="tool-btn"
        onClick={() => dispatch({ type: "SHOW_EXPORT_MODAL", payload: true })}
        title="Export (Ctrl+E)"
        data-testid="btn-export"
        style={{ color: "#e8902a" }}
      >
        <Download size={16} />
      </button>

      <div className="toolbar-sep" />
      <span className="toolbar-zoom">{Math.round(state.zoom * 100)}%</span>
      <span className="toolbar-zoom" data-testid="autosave-label">{autosaveLabel}</span>
    </div>
  );
}
