import {
  Diamond,
  Mic,
  Pause,
  Play,
  SkipBack,
  Speech,
  Flag,
} from "lucide-react";
import { useMemo, useRef } from "react";
import {
  clipPlayDurationMs,
  collectScheduledAudio,
} from "../engine/audio";
import {
  buildClipWindows,
  compositionDuration,
  getActiveComposition,
} from "../engine/composition";
import { MOUTH_SHAPES } from "../engine/lipsync";
import { uid } from "../engine/math";
import { useActiveAnimation, usePlaybackPose, useStore } from "../store";
import type { MouthShape } from "../types";

export function Timeline() {
  const { state, dispatch } = useStore();
  const anim = useActiveAnimation();
  const pose = usePlaybackPose();
  const trackRef = useRef<HTMLDivElement>(null);
  const isComp = state.playMode === "composition";
  const comp = getActiveComposition(state.project);
  const duration = isComp
    ? compositionDuration(state.project, comp)
    : anim.duration;
  const windows = useMemo(
    () => (isComp ? buildClipWindows(state.project, comp) : []),
    [isComp, state.project, comp],
  );

  const audioRows = useMemo(() => {
    return collectScheduledAudio(state.project, state.playMode, anim).map(
      (item) => ({
        ...item,
        widthMs: clipPlayDurationMs(item.clip, item.asset),
      }),
    );
  }, [state.project, state.playMode, anim]);

  const eventMarks = useMemo(() => {
    if (isComp) {
      const marks: {
        id: string;
        time: number;
        kind: string;
        name: string;
        mouthShape?: MouthShape;
      }[] = [];
      for (const w of windows) {
        for (const e of w.animation.events ?? []) {
          marks.push({
            id: `${w.clipId}-${e.id}`,
            time: w.start + e.time,
            kind: e.kind,
            name: e.name,
            mouthShape: e.mouthShape,
          });
        }
      }
      return marks;
    }
    return (anim.events ?? []).map((e) => ({
      id: e.id,
      time: e.time,
      kind: e.kind,
      name: e.name,
      mouthShape: e.mouthShape,
    }));
  }, [anim.events, isComp, windows]);

  const tracks = useMemo(() => {
    if (isComp) return [];
    const rows: {
      id: string;
      name: string;
      times: number[];
      kind: "bone" | "sprite" | "camera";
    }[] = [];
    rows.push({
      id: "__camera__",
      name: "Камера",
      times: (anim.cameraTrack ?? []).map((k) => k.time),
      kind: "camera",
    });
    for (const bone of state.project.bones) {
      const keys = anim.boneTracks[bone.id] ?? [];
      if (
        keys.length ||
        (state.selection?.kind === "bone" && state.selection.id === bone.id)
      ) {
        rows.push({
          id: bone.id,
          name: bone.name,
          times: keys.map((k) => k.time),
          kind: "bone",
        });
      }
    }
    const withKeys = rows.filter((r) => r.times.length || r.kind === "camera");
    const selected = rows.filter(
      (r) =>
        (state.selection?.kind === "camera" && r.kind === "camera") ||
        (state.selection &&
          state.selection.kind !== "camera" &&
          r.id === state.selection.id),
    );
    return [
      ...selected,
      ...withKeys.filter(
        (r) =>
          !(
            (state.selection?.kind === "camera" && r.kind === "camera") ||
            (state.selection &&
              state.selection.kind !== "camera" &&
              r.id === state.selection.id)
          ),
      ),
    ].slice(0, 8);
  }, [anim, isComp, state.project.bones, state.selection]);

  const scrub = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const t = ((clientX - rect.left) / rect.width) * duration;
    dispatch({
      type: "SET_TIME",
      time: Math.max(0, Math.min(duration, t)),
    });
  };

  const addLipsync = (shape: MouthShape) => {
    if (isComp) return;
    const label = MOUTH_SHAPES.find((s) => s.id === shape)?.label ?? shape;
    dispatch({
      type: "ADD_EVENT",
      event: {
        id: uid("evt"),
        time: Math.round(state.time),
        kind: "lipsync",
        name: label,
        mouthShape: shape,
      },
    });
  };

  const addMarker = () => {
    if (isComp) return;
    dispatch({
      type: "ADD_EVENT",
      event: {
        id: uid("evt"),
        time: Math.round(state.time),
        kind: "marker",
        name: "Маркер",
      },
    });
  };

  const placeAssetOnTimeline = (assetId: string) => {
    const asset = state.project.audioAssets.find((a) => a.id === assetId);
    if (!asset) return;
    dispatch({
      type: "ADD_AUDIO_CLIP",
      target: isComp ? "composition" : "animation",
      clip: {
        id: uid("aclip"),
        assetId: asset.id,
        name: asset.name,
        startTime: Math.round(state.time),
        trimIn: 0,
        trimOut: null,
        volume: 1,
        muted: false,
      },
    });
  };

  return (
    <div className="timeline">
      <div className="timeline-transport">
        <button
          className={`chip ${!isComp ? "active" : ""}`}
          onClick={() =>
            dispatch({ type: "SET_PLAY_MODE", playMode: "animation" })
          }
        >
          Клип
        </button>
        <button
          className={`chip ${isComp ? "active" : ""}`}
          onClick={() =>
            dispatch({ type: "SET_PLAY_MODE", playMode: "composition" })
          }
        >
          Мультик
        </button>
        <button
          className="icon-btn"
          title="В начало"
          onClick={() => dispatch({ type: "SET_TIME", time: 0 })}
        >
          <SkipBack size={16} />
        </button>
        <button
          className="icon-btn primary"
          title="Проигрывание"
          onClick={() =>
            dispatch({ type: "SET_PLAYING", playing: !state.playing })
          }
        >
          {state.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          className="icon-btn"
          title="Ключ на кости"
          disabled={
            isComp ||
            state.selection?.kind !== "bone" ||
            state.mode !== "animate"
          }
          onClick={() => dispatch({ type: "INSERT_BONE_KEY" })}
        >
          <Diamond size={16} />
        </button>
        <button
          className="chip mini"
          title="Ключ камеры"
          disabled={isComp}
          onClick={() => dispatch({ type: "INSERT_CAMERA_KEY" })}
        >
          Cam key
        </button>
        <button
          className={`chip mini ${state.selection?.kind === "camera" ? "active" : ""}`}
          onClick={() =>
            dispatch({ type: "SELECT", selection: { kind: "camera" } })
          }
        >
          Камера
        </button>
        {!isComp && (
          <label className="chk">
            <input
              type="checkbox"
              checked={state.autoKey}
              onChange={() => dispatch({ type: "TOGGLE", key: "autoKey" })}
            />
            Auto-Key
          </label>
        )}
        <div className="time-readout">
          <span>{(state.time / 1000).toFixed(2)}s</span>
          <span className="muted">/ {(duration / 1000).toFixed(2)}s</span>
          {pose.clipLabel && isComp && (
            <span className="muted"> · {pose.clipLabel}</span>
          )}
        </div>
        {!isComp && (
          <label className="field-inline">
            Длит.
            <input
              type="number"
              min={100}
              step={100}
              value={anim.duration}
              onChange={(e) =>
                dispatch({
                  type: "SET_DURATION",
                  duration: Number(e.target.value),
                })
              }
            />
            мс
          </label>
        )}
        <div className="tl-audio-tools">
          <span className="muted tiny">Аудио</span>
          {state.project.audioAssets.length === 0 ? (
            <span className="muted tiny">импорт ↑</span>
          ) : (
            <select
              className="tl-select"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) placeAssetOnTimeline(e.target.value);
                e.target.value = "";
              }}
              title="Поставить клип на playhead"
            >
              <option value="" disabled>
                + клип…
              </option>
              {state.project.audioAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
          {!isComp && (
            <>
              <button
                className="chip mini"
                title="Lipsync на playhead"
                onClick={() => addLipsync("A")}
              >
                <Speech size={12} /> Губы
              </button>
              <select
                className="tl-select"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) addLipsync(e.target.value as MouthShape);
                  e.target.value = "";
                }}
                title="Форма рта"
              >
                <option value="" disabled>
                  визема…
                </option>
                {MOUTH_SHAPES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                className="chip mini"
                title="Маркер события"
                onClick={addMarker}
              >
                <Flag size={12} /> Маркер
              </button>
            </>
          )}
        </div>
      </div>

      <div className="timeline-body">
        <div className="timeline-labels">
          <div className="tl-label tl-label-ruler" aria-hidden />
          <div className="tl-label tl-label-fixed">
            <Mic size={12} /> Аудио
          </div>
          <div className="tl-label tl-label-fixed">События</div>
          {isComp ? (
            windows.map((w) => (
              <div key={w.clipId} className="tl-label">
                {w.index + 1}. {w.animation.name}
              </div>
            ))
          ) : (
            <>
              {tracks.map((t) => (
                <div
                  key={t.id}
                  className={`tl-label ${
                    (t.kind === "camera" &&
                      state.selection?.kind === "camera") ||
                    (state.selection &&
                      state.selection.kind !== "camera" &&
                      state.selection.id === t.id)
                      ? "active"
                      : ""
                  }`}
                  onClick={() =>
                    dispatch({
                      type: "SELECT",
                      selection:
                        t.kind === "camera"
                          ? { kind: "camera" }
                          : { kind: t.kind, id: t.id },
                    })
                  }
                >
                  {t.name}
                </div>
              ))}
              {!tracks.length && (
                <div className="tl-label muted">Нет ключей — подвигайте кость</div>
              )}
            </>
          )}
        </div>
        <div
          className="timeline-tracks"
          ref={trackRef}
          onPointerDown={(e) => {
            scrub(e.clientX);
            const move = (ev: PointerEvent) => scrub(ev.clientX);
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        >
          <div className="tl-ruler">
            {Array.from({ length: 9 }, (_, i) => {
              const t = (duration * i) / 8;
              return (
                <span key={i} style={{ left: `${(i / 8) * 100}%` }}>
                  {(t / 1000).toFixed(1)}
                </span>
              );
            })}
          </div>
          <div className="tl-row tl-row-audio">
            {audioRows.map((row) => (
              <div
                key={row.clip.id + String(row.absStart)}
                className={`tl-audio-clip ${row.clip.muted ? "muted-clip" : ""}`}
                style={{
                  left: `${(row.absStart / duration) * 100}%`,
                  width: `${Math.max(0.8, (row.widthMs / duration) * 100)}%`,
                }}
                title={`${row.clip.name} · ${(row.widthMs / 1000).toFixed(2)}s`}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch({ type: "SET_TIME", time: row.absStart });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (isComp) {
                    const onComp = (comp.audioClips ?? []).some(
                      (c) => c.id === row.clip.id,
                    );
                    if (onComp) {
                      dispatch({
                        type: "DELETE_AUDIO_CLIP",
                        id: row.clip.id,
                        target: "composition",
                      });
                    }
                    return;
                  }
                  dispatch({
                    type: "DELETE_AUDIO_CLIP",
                    id: row.clip.id,
                    target: "animation",
                  });
                }}
              >
                <span>{row.clip.name}</span>
              </div>
            ))}
            {!audioRows.length && (
              <span className="tl-empty muted">Нет аудиодорожек</span>
            )}
          </div>
          <div className="tl-row tl-row-events">
            {eventMarks.map((ev) => (
              <button
                key={ev.id}
                className={`tl-event tl-event-${ev.kind}`}
                style={{ left: `${(ev.time / duration) * 100}%` }}
                title={`${ev.name}${ev.mouthShape ? ` (${ev.mouthShape})` : ""} @ ${(ev.time / 1000).toFixed(2)}s`}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch({ type: "SET_TIME", time: ev.time });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (isComp) return;
                  dispatch({ type: "DELETE_EVENT", id: ev.id });
                }}
              />
            ))}
            {!eventMarks.length && (
              <span className="tl-empty muted">Нет событий / lipsync</span>
            )}
          </div>
          {isComp
            ? windows.map((w) => (
                <div key={w.clipId} className="tl-row">
                  <div
                    className="tl-clip-block"
                    style={{
                      left: `${(w.start / duration) * 100}%`,
                      width: `${((w.end - w.start) / duration) * 100}%`,
                    }}
                    title={w.animation.name}
                  />
                </div>
              ))
            : tracks.map((t) => (
                <div key={t.id} className="tl-row">
                  {t.times.map((time) => (
                    <button
                      key={`${t.id}-${time}`}
                      className="tl-key"
                      style={{ left: `${(time / duration) * 100}%` }}
                      title={`${(time / 1000).toFixed(2)}s`}
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatch({ type: "SET_TIME", time });
                        dispatch({
                          type: "SELECT",
                          selection:
                            t.kind === "camera"
                              ? { kind: "camera" }
                              : { kind: t.kind, id: t.id },
                        });
                      }}
                    />
                  ))}
                </div>
              ))}
          <div
            className="tl-playhead"
            style={{ left: `${(state.time / Math.max(1, duration)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
