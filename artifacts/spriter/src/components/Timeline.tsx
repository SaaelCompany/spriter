import { useRef, useEffect, useCallback, useState } from "react";
import {
  SkipBack, SkipForward, ChevronLeft, ChevronRight, Play, Pause, Plus, RefreshCw, Copy, ClipboardPaste
} from "lucide-react";
import { CurveType, ProjectState, SelectedKey } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { getInterpolatedBones, getInterpolatedSprites, getInterpolatedCamera, spriteTransformOf, cameraTransformOf } from "@/spriter/interpolation";
import { resolveView } from "@/spriter/resolve";
import { getKeyClipboard, setKeyClipboard } from "@/spriter/keyClipboard";
import { sceneLength } from "@/spriter/normalize";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
  onAddKeyframe: (boneId: string) => void;
}

interface Track {
  kind: SelectedKey["kind"] | "clip";
  id: string;
  label: string;
  color: string;
  keys: { time: number; curveType?: CurveType }[];
  bars?: { id: string; start: number; duration: number; label: string }[];
}

const TRACK_HEIGHT = 22;
const LABEL_W = 168;
const FRAME_W = 10;
const CURVES: CurveType[] = ["linear", "instant", "quadratic", "cubic"];

export default function Timeline({ state, dispatch, onAddKeyframe }: Props) {
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const tracksRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const draggingPlayhead = useRef(false);
  const keyDrag = useRef<{ kind: SelectedKey["kind"]; id: string; time: number } | null>(null);
  const [trackAreaWidth, setTrackAreaWidth] = useState(400);
  const [dragPreview, setDragPreview] = useState<{ kind: SelectedKey["kind"]; id: string; from: number; to: number } | null>(null);

  const view = resolveView(state);
  const scene = state.playMode === "scene" ? state.scenes.find(item => item.id === state.activeSceneId) ?? null : null;
  const anim = view.anim;
  const length = state.playMode === "scene" && scene ? sceneLength(scene) : (anim?.length ?? 0);
  const contentWidth = Math.max((length + 10) * FRAME_W, 400);
  const totalWidth = Math.max(contentWidth, trackAreaWidth);

  const tracks: Track[] = [];
  if (scene) {
    tracks.push({
      kind: "clip",
      id: "clips",
      label: "Clips",
      color: "#4a9eff",
      keys: [],
      bars: scene.clips.map(clip => ({
        id: clip.id,
        start: clip.start,
        duration: clip.duration,
        label: state.entity.animations.find(a => a.id === clip.animationId)?.name ?? "clip",
      })),
    });
    for (const clip of scene.audioClips) {
      tracks.push({
        kind: "audio",
        id: clip.id,
        label: clip.name,
        color: "#44cc88",
        keys: [],
        bars: [{ id: clip.id, start: clip.start, duration: clip.duration || 12, label: clip.name }],
      });
    }
  } else if (anim) {
    tracks.push({
      kind: "camera",
      id: "camera",
      label: "Camera",
      color: "#4a9eff",
      keys: anim.cameraKeys ?? [],
    });
    for (const bone of state.entity.bones) {
      tracks.push({
        kind: "bone",
        id: bone.id,
        label: bone.name,
        color: bone.color,
        keys: anim.boneTimelines.find(t => t.boneId === bone.id)?.keys || [],
      });
    }
    for (const slot of state.entity.spriteSlots) {
      tracks.push({
        kind: "sprite",
        id: slot.id,
        label: slot.name,
        color: "#d0a0ff",
        keys: anim.spriteTimelines.find(t => t.slotId === slot.id)?.keys || [],
      });
    }
    if (anim.events.length) {
      tracks.push({
        kind: "event",
        id: "mouth",
        label: "Mouth",
        color: "#ff88aa",
        keys: anim.events.map(event => ({ time: event.time })),
      });
    }
    for (const clip of anim.audioClips ?? []) {
      tracks.push({
        kind: "audio",
        id: clip.id,
        label: clip.name,
        color: "#44cc88",
        keys: [],
        bars: [{ id: clip.id, start: clip.start, duration: clip.duration || Math.round((state.audioAssets.find(a => a.id === clip.assetId)?.duration ?? 1) * anim.fps), label: clip.name }],
      });
    }
  }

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
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    const maxFrame = Math.max(length + 10, Math.ceil(w / FRAME_W));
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
    const px = state.currentFrame * FRAME_W;
    ctx.fillStyle = "#ff4444";
    ctx.fillRect(px - 1, 0, 2, 20);
    ctx.beginPath();
    ctx.moveTo(px - 5, 0);
    ctx.lineTo(px + 5, 0);
    ctx.lineTo(px, 8);
    ctx.closePath();
    ctx.fill();
  }, [length, state.currentFrame, totalWidth]);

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

      track.bars?.forEach(bar => {
        const x = bar.start * FRAME_W;
        const width = Math.max(8, bar.duration * FRAME_W);
        ctx.fillStyle = "rgba(74,158,255,0.35)";
        ctx.fillRect(x, y + 4, width, TRACK_HEIGHT - 8);
        ctx.fillStyle = "#dcecff";
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillText(bar.label, x + 4, y + 14);
      });

      track.keys.forEach(k => {
        const preview = dragPreview && dragPreview.kind === track.kind && dragPreview.id === (track.kind === "event" ? dragPreview.id : track.id) && dragPreview.from === k.time
          ? dragPreview.to
          : k.time;
        const kx = preview * FRAME_W;
        const ky = y + TRACK_HEIGHT / 2;
        const size = 5;
        const selected = state.selectedKey?.kind === track.kind && state.selectedKey.time === k.time && (track.kind === "event" ? true : state.selectedKey.id === track.id);
        ctx.beginPath();
        ctx.moveTo(kx, ky - size);
        ctx.lineTo(kx + size, ky);
        ctx.lineTo(kx, ky + size);
        ctx.lineTo(kx - size, ky);
        ctx.closePath();
        ctx.fillStyle = selected ? "#ffffff" : track.kind === "event" ? "#ff88aa" : "#e8902a";
        ctx.fill();
        ctx.strokeStyle = "#fff8e0";
        ctx.lineWidth = 0.5;
        ctx.stroke();
      });
    });

    const px = state.currentFrame * FRAME_W;
    ctx.strokeStyle = "#ff4444";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [tracks, state.currentFrame, state.selectedKey, totalWidth, dragPreview]);

  useEffect(() => { drawRuler(); }, [drawRuler]);
  useEffect(() => { drawTracks(); }, [drawTracks]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setTrackAreaWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const onScroll = () => {
      if (labelsRef.current) labelsRef.current.scrollTop = el.scrollTop;
    };
    el.addEventListener("scroll", onScroll);
    return () => { ro.disconnect(); el.removeEventListener("scroll", onScroll); };
  }, []);

  if (!anim && !scene) return <div className="timeline-empty">No animation</div>;

  const getFrameFromX = (clientX: number, canvasEl: HTMLElement) => {
    const rect = canvasEl.getBoundingClientRect();
    const x = clientX - rect.left + (scrollRef.current?.scrollLeft || 0);
    return Math.max(0, Math.min(length, Math.round(x / FRAME_W)));
  };

  const handleRulerMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    draggingPlayhead.current = true;
    dispatch({ type: "SET_FRAME", payload: getFrameFromX(e.clientX, e.currentTarget) });
  };

  const hitKey = (track: Track, frame: number) => {
    if (track.kind === "event" && anim) {
      return anim.events.find(event => Math.abs(event.time - frame) <= 1) ?? null;
    }
    const key = track.keys.find(k => Math.abs(k.time - frame) <= 1);
    return key ? { id: track.id, time: key.time } : null;
  };

  const handleTrackMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + (scrollRef.current?.scrollLeft || 0);
    const y = e.clientY - rect.top;
    const frame = Math.max(0, Math.round(x / FRAME_W));
    const trackIdx = Math.floor(y / TRACK_HEIGHT);
    const track = tracks[trackIdx];
    if (!track) return;

    if (track.kind === "clip" && scene) {
      const bar = track.bars?.find(item => frame >= item.start && frame <= item.start + item.duration);
      dispatch({ type: "SET_FRAME", payload: frame });
      return;
    }

    const near = hitKey(track, frame);
    if (e.button === 2 && near) {
      if (track.kind === "bone") dispatch({ type: "DELETE_KEYFRAME", payload: { boneId: track.id, time: near.time } });
      if (track.kind === "sprite") dispatch({ type: "DELETE_SPRITE_KEYFRAME", payload: { slotId: track.id, time: near.time } });
      if (track.kind === "camera") dispatch({ type: "DELETE_CAMERA_KEY", payload: { time: near.time } });
      if (track.kind === "event" && "id" in near) dispatch({ type: "DELETE_EVENT", payload: String(near.id) });
      if (track.kind === "audio") dispatch({ type: "DELETE_AUDIO_CLIP", payload: { target: scene ? "scene" : "animation", id: track.id } });
      dispatch({ type: "SELECT_KEY", payload: null });
      return;
    }

    if (near && track.kind !== "clip") {
      const id = track.kind === "event" && "id" in near ? String(near.id) : track.id;
      dispatch({ type: "SELECT_KEY", payload: { kind: track.kind as SelectedKey["kind"], id, time: near.time } });
      keyDrag.current = { kind: track.kind as SelectedKey["kind"], id, time: near.time };
      dispatch({ type: "SET_FRAME", payload: near.time });
    } else {
      dispatch({ type: "SELECT_KEY", payload: null });
      dispatch({ type: "SET_FRAME", payload: frame });
    }

    if (track.kind === "bone") dispatch({ type: "SELECT_BONE", payload: track.id });
    if (track.kind === "sprite") dispatch({ type: "SELECT_SLOT", payload: track.id });
    if (track.kind === "camera") dispatch({ type: "SELECT_CAMERA", payload: true });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (draggingPlayhead.current) {
      const el = rulerRef.current;
      if (!el) return;
      dispatch({ type: "SET_FRAME", payload: getFrameFromX(e.clientX, el) });
    }
    if (keyDrag.current && tracksRef.current) {
      const to = getFrameFromX(e.clientX, tracksRef.current);
      setDragPreview({ ...keyDrag.current, from: keyDrag.current.time, to });
    }
  };

  const handleMouseUp = () => {
    if (keyDrag.current && dragPreview && dragPreview.to !== dragPreview.from) {
      dispatch({
        type: "MOVE_KEY",
        payload: { kind: keyDrag.current.kind, id: keyDrag.current.id, from: keyDrag.current.time, to: dragPreview.to },
      });
    }
    draggingPlayhead.current = false;
    keyDrag.current = null;
    setDragPreview(null);
  };

  const keyTimesForNavigation = () => {
    const times = tracks.flatMap(track => track.keys.map(k => k.time));
    return [...new Set(times)].sort((a, b) => a - b);
  };

  const prevKeyframe = () => {
    const prev = [...keyTimesForNavigation()].reverse().find(time => time < state.currentFrame - 0.001);
    if (prev !== undefined) dispatch({ type: "SET_FRAME", payload: prev });
  };

  const nextKeyframe = () => {
    const next = keyTimesForNavigation().find(time => time > state.currentFrame + 0.001);
    if (next !== undefined) dispatch({ type: "SET_FRAME", payload: next });
  };

  const addKeyAtPlayhead = () => {
    if (!anim) return;
    const frame = Math.round(view.frame);
    if (state.selectedSlotId) {
      const slot = getInterpolatedSprites(state.entity.spriteSlots, anim, frame).find(item => item.id === state.selectedSlotId);
      if (slot) dispatch({ type: "ADD_SPRITE_KEYFRAME", payload: { slotId: slot.id, frame, transform: spriteTransformOf(slot) } });
      return;
    }
    if (state.selectedCamera) {
      const camera = getInterpolatedCamera(state.camera, anim, frame);
      dispatch({ type: "ADD_CAMERA_KEY", payload: { frame, transform: cameraTransformOf(camera) } });
      return;
    }
    if (state.selectedBoneId) onAddKeyframe(state.selectedBoneId);
  };

  const copyKeys = () => {
    if (!anim) return;
    const frame = Math.round(state.currentFrame);
    if (state.selectedKey) {
      const key = state.selectedKey;
      if (key.kind === "bone") {
        const found = anim.boneTimelines.find(t => t.boneId === key.id)?.keys.find(k => k.time === key.time);
        if (found) setKeyClipboard({ bones: [{ boneId: key.id, key: found }], sprites: [], camera: null, events: [] });
      } else if (key.kind === "sprite") {
        const found = anim.spriteTimelines.find(t => t.slotId === key.id)?.keys.find(k => k.time === key.time);
        if (found) setKeyClipboard({ bones: [], sprites: [{ slotId: key.id, key: found }], camera: null, events: [] });
      } else if (key.kind === "camera") {
        const found = anim.cameraKeys.find(k => k.time === key.time) ?? null;
        setKeyClipboard({ bones: [], sprites: [], camera: found, events: [] });
      } else if (key.kind === "event") {
        const found = anim.events.find(event => event.id === key.id);
        if (found) setKeyClipboard({ bones: [], sprites: [], camera: null, events: [found] });
      }
      return;
    }
    setKeyClipboard({
      bones: anim.boneTimelines.flatMap(t => t.keys.filter(k => k.time === frame).map(key => ({ boneId: t.boneId, key }))),
      sprites: anim.spriteTimelines.flatMap(t => t.keys.filter(k => k.time === frame).map(key => ({ slotId: t.slotId, key }))),
      camera: anim.cameraKeys.find(k => k.time === frame) ?? null,
      events: anim.events.filter(event => event.time === frame),
    });
  };

  const pasteKeys = () => {
    const clip = getKeyClipboard();
    if (!clip) return;
    dispatch({ type: "PASTE_KEYS", payload: { frame: Math.round(state.currentFrame), ...clip } });
  };

  const selectedCurve = (() => {
    if (!anim || !state.selectedKey) return "";
    const key = state.selectedKey;
    if (key.kind === "bone") return anim.boneTimelines.find(t => t.boneId === key.id)?.keys.find(k => k.time === key.time)?.curveType ?? "";
    if (key.kind === "sprite") return anim.spriteTimelines.find(t => t.slotId === key.id)?.keys.find(k => k.time === key.time)?.curveType ?? "";
    if (key.kind === "camera") return anim.cameraKeys.find(k => k.time === key.time)?.curveType ?? "";
    return "";
  })();

  return (
    <div className="timeline-panel" data-testid="timeline-panel" onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}>
      <div className="timeline-controls">
        <select
          className="anim-select"
          value={state.playMode === "scene" ? `scene:${state.activeSceneId ?? ""}` : state.activeAnimationId}
          onChange={e => {
            const value = e.target.value;
            if (value.startsWith("scene:")) dispatch({ type: "SET_ACTIVE_SCENE", payload: value.slice(6) });
            else dispatch({ type: "SET_ACTIVE_ANIMATION", payload: value });
          }}
          data-testid="anim-selector"
        >
          {state.entity.animations.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          {state.scenes.map(item => <option key={item.id} value={`scene:${item.id}`}>Scene: {item.name}</option>)}
        </select>
        <button className="tl-btn" onClick={() => dispatch({ type: "ADD_ANIMATION" })} title="New Animation" data-testid="btn-new-anim"><Plus size={12} /></button>
        <button className="tl-btn" onClick={() => dispatch({ type: "ADD_SCENE" })} title="New Scene">Scene</button>

        <div className="tl-sep" />

        <button className="tl-btn" onClick={() => dispatch({ type: "SET_FRAME", payload: 0 })} title="First Frame" data-testid="btn-first-frame"><SkipBack size={12} /></button>
        <button className="tl-btn" onClick={prevKeyframe} title="Prev Keyframe"><ChevronLeft size={12} /></button>
        <button className="tl-btn play-btn" onClick={() => dispatch({ type: "SET_PLAYING", payload: !state.isPlaying })} title={state.isPlaying ? "Pause" : "Play"} data-testid="btn-play">
          {state.isPlaying ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button className="tl-btn" onClick={nextKeyframe} title="Next Keyframe"><ChevronRight size={12} /></button>
        <button className="tl-btn" onClick={() => dispatch({ type: "SET_FRAME", payload: length })} title="Last Frame" data-testid="btn-last-frame"><SkipForward size={12} /></button>

        <div className="tl-sep" />

        <span className="tl-label">Frame</span>
        <input
          type="number"
          className="frame-input"
          value={Math.round(state.currentFrame * 100) / 100}
          min={0}
          max={length}
          onChange={e => dispatch({ type: "SET_FRAME", payload: parseInt(e.target.value) || 0 })}
          data-testid="frame-input"
        />
        <span className="tl-label">/ {length}</span>

        <div className="tl-sep" />

        <span className="tl-label">FPS</span>
        <input
          type="number"
          className="frame-input"
          value={scene?.fps ?? anim?.fps ?? 12}
          min={1}
          max={120}
          onChange={e => {
            const fps = parseInt(e.target.value) || 12;
            if (scene) dispatch({ type: "UPDATE_SCENE", payload: { id: scene.id, fps } });
            else if (anim) dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, fps } });
          }}
          data-testid="fps-input"
        />

        <div className="tl-sep" />

        {anim && !scene && (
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
        )}

        <div className="tl-sep" />
        <button className="tl-btn key-btn" onClick={addKeyAtPlayhead} title="Add key for selection" data-testid="btn-add-keyframe">
          <Plus size={12} /> Key
        </button>
        <button className="tl-btn" onClick={copyKeys} title="Copy keys (Ctrl+C)"><Copy size={12} /></button>
        <button className="tl-btn" onClick={pasteKeys} title="Paste keys (Ctrl+V)"><ClipboardPaste size={12} /></button>
        {selectedCurve && state.selectedKey && (
          <select
            className="anim-select"
            value={selectedCurve}
            onChange={e => dispatch({
              type: "UPDATE_KEY_CURVE",
              payload: { kind: state.selectedKey!.kind, id: state.selectedKey!.id, time: state.selectedKey!.time, curveType: e.target.value as CurveType },
            })}
            data-testid="curve-select"
          >
            {CURVES.map(curve => <option key={curve} value={curve}>{curve}</option>)}
          </select>
        )}
      </div>

      <div className="timeline-body">
        <div className="tl-labels" style={{ width: LABEL_W }} ref={labelsRef}>
          <div style={{ height: 20, background: "#16161d", borderBottom: "1px solid #2a2a38" }} />
          {tracks.map(track => (
            <div
              key={`${track.kind}-${track.id}`}
              className={`tl-track-label${
                (track.kind === "bone" && state.selectedBoneId === track.id) ||
                (track.kind === "sprite" && state.selectedSlotId === track.id) ||
                (track.kind === "camera" && state.selectedCamera) ? " selected" : ""
              }`}
              style={{ height: TRACK_HEIGHT }}
              onClick={() => {
                if (track.kind === "bone") dispatch({ type: "SELECT_BONE", payload: track.id });
                if (track.kind === "sprite") dispatch({ type: "SELECT_SLOT", payload: track.id });
                if (track.kind === "camera") dispatch({ type: "SELECT_CAMERA", payload: true });
              }}
            >
              <span className="bone-dot" style={{ background: track.color }} />
              <span className="tl-track-name">{track.label}</span>
            </div>
          ))}
        </div>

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
