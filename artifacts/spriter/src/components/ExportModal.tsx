import { useState, useCallback, useEffect } from "react";
import { X, Download, Film, Image, Clapperboard } from "lucide-react";
import { ProjectState } from "@/spriter/types";
import { exportPNG, exportGIF, exportWebM, ExportOptions } from "@/spriter/export";

interface Props {
  state: ProjectState;
  onClose: () => void;
}

type Format = "png" | "gif" | "webm";

export default function ExportModal({ state, onClose }: Props) {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);

  const [format, setFormat] = useState<Format>("gif");
  const [width, setWidth] = useState(state.camera.width);
  const [height, setHeight] = useState(state.camera.height);
  const [startFrame, setStartFrame] = useState(0);
  const [endFrame, setEndFrame] = useState(anim?.length ?? 48);
  const [fps, setFps] = useState(anim?.fps ?? 12);
  const [transparent, setTransparent] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState("");
  const [error, setError] = useState("");

  const isAnimated = format !== "png";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const syncFromCamera = () => {
    setWidth(Math.round(state.camera.width));
    setHeight(Math.round(state.camera.height));
  };

  const handleExport = useCallback(async () => {
    setError("");
    setProgress(0);
    setProgressLabel("Starting...");

    const opts: ExportOptions = {
      format,
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      startFrame: Math.round(startFrame),
      endFrame: Math.round(endFrame),
      fps: Math.max(1, Math.round(fps)),
      transparent,
      onProgress: (pct, label) => {
        setProgress(pct);
        setProgressLabel(label);
      },
    };

    try {
      if (format === "png") {
        await exportPNG(state, opts);
      } else if (format === "gif") {
        await exportGIF(state, opts);
      } else {
        await exportWebM(state, opts);
      }
      setProgress(100);
      setProgressLabel("Export complete!");
      setTimeout(() => {
        setProgress(null);
        onClose();
      }, 1200);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(`Export failed: ${msg}`);
      setProgress(null);
    }
  }, [format, width, height, startFrame, endFrame, fps, transparent, state, onClose]);

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" data-testid="export-modal">
        <div className="modal-header">
          <span><Clapperboard size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />Export Animation</span>
          <button className="modal-close" onClick={onClose}><X size={14} /></button>
        </div>

        <div className="modal-body">
          {/* Format */}
          <div className="modal-section">
            <div className="modal-section-title">Format</div>
            <div className="format-grid">
              {([
                { id: "png",  label: "PNG",  desc: "Single frame image", icon: <Image size={16} /> },
                { id: "gif",  label: "GIF",  desc: "Animated (all frames)", icon: <Film size={16} /> },
                { id: "webm", label: "WebM", desc: "Video (MP4-compatible)", icon: <Download size={16} /> },
              ] as { id: Format; label: string; desc: string; icon: React.ReactNode }[]).map(f => (
                <button
                  key={f.id}
                  className={`format-btn${format === f.id ? " active" : ""}`}
                  onClick={() => setFormat(f.id)}
                >
                  {f.icon}
                  <span className="format-label">{f.label}</span>
                  <span className="format-desc">{f.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Resolution */}
          <div className="modal-section">
            <div className="modal-section-title">
              Resolution
              <button className="modal-link-btn" onClick={syncFromCamera}>Sync from Camera</button>
            </div>
            <div className="modal-row">
              <label className="modal-label">Width</label>
              <input className="modal-input" type="number" value={width} min={1} max={4096}
                onChange={e => setWidth(parseInt(e.target.value) || 400)} />
              <label className="modal-label" style={{ marginLeft: 8 }}>Height</label>
              <input className="modal-input" type="number" value={height} min={1} max={4096}
                onChange={e => setHeight(parseInt(e.target.value) || 300)} />
              <span className="modal-unit">px</span>
            </div>
          </div>

          {/* Frame range */}
          {isAnimated && (
            <div className="modal-section">
              <div className="modal-section-title">Frame Range</div>
              <div className="modal-row">
                <label className="modal-label">Start</label>
                <input className="modal-input modal-input-sm" type="number" value={startFrame} min={0}
                  max={anim?.length ?? 9999} onChange={e => setStartFrame(parseInt(e.target.value) || 0)} />
                <label className="modal-label" style={{ marginLeft: 8 }}>End</label>
                <input className="modal-input modal-input-sm" type="number" value={endFrame} min={0}
                  max={anim?.length ?? 9999} onChange={e => setEndFrame(parseInt(e.target.value) || 1)} />
                <label className="modal-label" style={{ marginLeft: 8 }}>FPS</label>
                <input className="modal-input modal-input-sm" type="number" value={fps} min={1} max={60}
                  onChange={e => setFps(parseInt(e.target.value) || 12)} />
              </div>
              <div className="modal-hint">
                ~{((endFrame - startFrame + 1) / fps).toFixed(1)}s · {endFrame - startFrame + 1} frames
              </div>
            </div>
          )}

          {/* Background */}
          {format !== "webm" && (
            <div className="modal-section">
              <div className="modal-section-title">Background</div>
              <label className="modal-checkbox-row">
                <input type="checkbox" checked={transparent} onChange={e => setTransparent(e.target.checked)} />
                Transparent background (alpha channel)
              </label>
            </div>
          )}

          {/* Error */}
          {error && <div className="modal-error">{error}</div>}

          {/* Progress */}
          {progress !== null && (
            <div className="modal-progress-wrap">
              <div className="modal-progress-bar" style={{ width: `${progress}%` }} />
              <span className="modal-progress-label">{progressLabel}</span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="modal-btn-cancel" onClick={onClose} disabled={progress !== null && progress < 100}>
            Cancel
          </button>
          <button
            className="modal-btn-export"
            onClick={handleExport}
            disabled={progress !== null && progress < 100}
            data-testid="btn-do-export"
          >
            <Download size={14} />
            Export {format.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
}
