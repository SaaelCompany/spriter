import { useRef, useEffect, useCallback, useState } from "react";
import {
  SkipBack, SkipForward, ChevronLeft, ChevronRight, Play, Pause, Plus, Trash2, RefreshCw
} from "lucide-react";
import { ProjectState, BoneTimelineKey } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { getInterpolatedBones } from "@/spriter/interpolation";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
  onAddKeyframe: (boneId: string) => void;
}

const TRACK_HEIGHT = 22;
const LABEL_W = 160;
const FRAME_W = 10; // px per frame at zoom 1

export default function Timeline({ state, dispatch, onAddKeyframe }: Props) {
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const tracksRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const draggingPlayhead = useRef(false);
  const [trackAreaWidth, setTrackAreaWidth] = useState(400);

  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  const contentWidth = Math.max(((anim?.length ?? 0) + 10) * FRAME_W, 400);
  const totalWidth = Math.max(contentWidth, trackAreaWidth);
  const tracks = state.entity.bones.map(b => ({
    id: b.id,
    label: b.name,
    color: b.color,
    keys: anim?.boneTimelines.find(t => t.boneId === b.id)?.keys || []
  }));

  const canvasH = Math.max(tracks.length * TRACK_HEIGHT, 80);

  const drawRuler = useCallback(() => {
    const canvas = rulerRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    ctx.clearRect(0, 0, w, 20);
    ctx.fillStyle = "#1a1a24";
    ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = "#555568";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    const maxFrame = Math.max((anim?.length ?? 0) + 10, Math.ceil(w / FRAME_W));
    for (let f = 0; f <= maxFrame; f++) {
      const x = f * FRAME_W;
      if (x > w) break;
      if (f % 5 === 0) {
        ctx.fillStyle = "#777788";
        ctx.fillRect(x, 14, 1, 6);
        ctx.fillStyle = "#aaaacc";
        ctx.fillText(String(f), x, 10);
      } else {
        ctx.fillStyle = "#333344";
        ctx.fillRect(x, 17, 1, 3);
      }
    }
    // playhead
    const px = state.currentFrame * FRAME_W;
    ctx.fillStyle = "#ff4444";
    ctx.fillRect(px - 1, 0, 2, 20);
    ctx.beginPath();
    ctx.moveTo(px - 5, 0);
    ctx.lineTo(px + 5, 0);
    ctx.lineTo(px, 8);
    ctx.closePath();
    ctx.fillStyle = "#ff4444";
    ctx.fill();
  }, [anim?.length, state.currentFrame, totalWidth]);

  const drawTracks = useCallback(() => {
    const canvas = tracksRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    tracks.forEach((track, i) => {
      const y = i * TRACK_HEIGHT;
      ctx.fillStyle = i % 2 === 0 ? "#1a1a24" : "#1e1e2a";
      ctx.fillRect(0, y, w, TRACK_HEIGHT);
      ctx.strokeStyle = "#2a2a38";
      ctx.lineWidth = 1;
      ctx.strokeRect(0, y, w, TRACK_HEIGHT);

      // Keyframes
      track.keys.forEach(k => {
        const kx = k.time * FRAME_W;
        const ky = y + TRACK_HEIGHT / 2;
        const size = 5;
        const selected = false;
        ctx.beginPath();
        ctx.moveTo(kx, ky - size);
        ctx.lineTo(kx + size, ky);
        ctx.lineTo(kx, ky + size);
        ctx.lineTo(kx - size, ky);
        ctx.closePath();
        ctx.fillStyle = "#e8902a";
        ctx.fill();
        ctx.strokeStyle = "#fff8e0";
        ctx.lineWidth = 0.5;
        ctx.stroke();
      });
    });

    // Playhead line
    const px = state.currentFrame * FRAME_W;
    ctx.strokeStyle = "#ff4444";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [tracks, state.currentFrame, totalWidth]);

  useEffect(() => { drawRuler(); }, [drawRuler]);
  useEffect(() => { drawTracks(); }, [drawTracks]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setTrackAreaWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!anim) return <div className="timeline-empty">No animation</div>;

  const getFrameFromX = (clientX: number, canvasEl: HTMLElement) => {
    const rect = canvasEl.getBoundingClientRect();
    const x = clientX - rect.left + (scrollRef.current?.scrollLeft || 0);
    return Math.max(0, Math.min(anim.length, Math.round(x / FRAME_W)));
  };

  const handleRulerMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    draggingPlayhead.current = true;
    const f = getFrameFromX(e.clientX, e.currentTarget);
    dispatch({ type: "SET_FRAME", payload: f });
  };

  const handleTrackMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + (scrollRef.current?.scrollLeft || 0);
    const y = e.clientY - rect.top;
    const frame = Math.max(0, Math.round(x / FRAME_W));
    const trackIdx = Math.floor(y / TRACK_HEIGHT);
    const track = tracks[trackIdx];
    if (!track) return;

    // Check if click is near an existing keyframe
    const nearKey = track.keys.find(k => Math.abs(k.time - frame) <= 1);
    if (e.button === 2 && nearKey) {
      // Right click: delete keyframe
      dispatch({ type: "DELETE_KEYFRAME", payload: { boneId: track.id, time: nearKey.time } });
      return;
    }

    // Select the bone
    dispatch({ type: "SELECT_BONE", payload: track.id });
    // Scrub playhead
    dispatch({ type: "SET_FRAME", payload: frame });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (draggingPlayhead.current) {
      const el = rulerRef.current;
      if (!el) return;
      const f = getFrameFromX(e.clientX, el);
      dispatch({ type: "SET_FRAME", payload: f });
    }
  };

  const handleMouseUp = () => { draggingPlayhead.current = false; };

  const keyTimesForNavigation = () => {
    const selected = anim.boneTimelines.find(t => t.boneId === state.selectedBoneId);
    const source = selected && selected.keys.length > 0 ? [selected] : anim.boneTimelines;
    return [...new Set(source.flatMap(t => t.keys.map(k => k.time)))].sort((a, b) => a - b);
  };

  const prevKeyframe = () => {
    const times = keyTimesForNavigation();
    const prev = [...times].reverse().find(time => time < state.currentFrame - 0.001);
    if (prev !== undefined) dispatch({ type: "SET_FRAME", payload: prev });
  };

  const nextKeyframe = () => {
    const times = keyTimesForNavigation();
    const next = times.find(time => time > state.currentFrame + 0.001);
    if (next !== undefined) dispatch({ type: "SET_FRAME", payload: next });
  };

  return (
    <div className="timeline-panel" data-testid="timeline-panel" onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}>
      {/* Controls */}
      <div className="timeline-controls">
        <select
          className="anim-select"
          value={state.activeAnimationId}
          onChange={e => dispatch({ type: "SET_ACTIVE_ANIMATION", payload: e.target.value })}
          data-testid="anim-selector"
        >
          {state.entity.animations.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button className="tl-btn" onClick={() => dispatch({ type: "ADD_ANIMATION" })} title="New Animation" data-testid="btn-new-anim"><Plus size={12} /></button>

        <div className="tl-sep" />

        <button className="tl-btn" onClick={() => dispatch({ type: "SET_FRAME", payload: 0 })} title="First Frame" data-testid="btn-first-frame"><SkipBack size={12} /></button>
        <button className="tl-btn" onClick={prevKeyframe} title="Prev Keyframe"><ChevronLeft size={12} /></button>
        <button className="tl-btn play-btn" onClick={() => dispatch({ type: "SET_PLAYING", payload: !state.isPlaying })} title={state.isPlaying ? "Pause" : "Play"} data-testid="btn-play">
          {state.isPlaying ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button className="tl-btn" onClick={nextKeyframe} title="Next Keyframe"><ChevronRight size={12} /></button>
        <button className="tl-btn" onClick={() => dispatch({ type: "SET_FRAME", payload: anim.length })} title="Last Frame" data-testid="btn-last-frame"><SkipForward size={12} /></button>

        <div className="tl-sep" />

        <span className="tl-label">Frame</span>
        <input
          type="number"
          className="frame-input"
          value={Math.round(state.currentFrame * 100) / 100}
          min={0}
          max={anim.length}
          onChange={e => dispatch({ type: "SET_FRAME", payload: parseInt(e.target.value) || 0 })}
          data-testid="frame-input"
        />
        <span className="tl-label">/ {anim.length}</span>

        <div className="tl-sep" />

        <span className="tl-label">FPS</span>
        <input
          type="number"
          className="frame-input"
          value={anim.fps}
          min={1}
          max={120}
          onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, fps: parseInt(e.target.value) || 12 } })}
          data-testid="fps-input"
        />

        <div className="tl-sep" />

        <label className="tl-label" style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
          <RefreshCw size={10} />
          <input
            type="checkbox"
            checked={anim.loop}
            onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, loop: e.target.checked } })}
            data-testid="loop-toggle"
            style={{ width: 12, height: 12 }}
          />
          Loop
        </label>

        {state.selectedBoneId && (
          <>
            <div className="tl-sep" />
            <button
              className="tl-btn key-btn"
              onClick={() => onAddKeyframe(state.selectedBoneId!)}
              title="Add Keyframe for selected bone"
              data-testid="btn-add-keyframe"
            >
              <Plus size={12} /> Key
            </button>
          </>
        )}
      </div>

      {/* Track area */}
      <div className="timeline-body">
        {/* Labels column */}
        <div className="tl-labels" style={{ width: LABEL_W }}>
          <div style={{ height: 20, background: "#16161d", borderBottom: "1px solid #2a2a38" }} />
          {tracks.map((track, i) => (
            <div
              key={track.id}
              className={`tl-track-label${state.selectedBoneId === track.id ? " selected" : ""}`}
              style={{ height: TRACK_HEIGHT }}
              onClick={() => dispatch({ type: "SELECT_BONE", payload: track.id })}
            >
              <span className="bone-dot" style={{ background: track.color }} />
              <span className="tl-track-name">{track.label}</span>
            </div>
          ))}
        </div>

        {/* Scrollable tracks */}
        <div className="tl-tracks-scroll" ref={scrollRef}>
          <canvas
            ref={rulerRef}
            width={totalWidth}
            height={20}
            className="tl-ruler"
            onMouseDown={handleRulerMouseDown}
            style={{ display: "block", cursor: "col-resize" }}
          />
          <canvas
            ref={tracksRef}
            width={totalWidth}
            height={Math.max(canvasH, 80)}
            className="tl-tracks"
            onMouseDown={handleTrackMouseDown}
            onContextMenu={e => e.preventDefault()}
            style={{ display: "block", cursor: "crosshair" }}
          />
        </div>
      </div>
    </div>
  );
}
