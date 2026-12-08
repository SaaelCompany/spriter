import { Diamond, Pause, Play, SkipBack } from "lucide-react";
import { useMemo, useRef } from "react";
import {
  buildClipWindows,
  compositionDuration,
  getActiveComposition,
} from "../engine/composition";
import { useActiveAnimation, usePlaybackPose, useStore } from "../store";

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
    ].slice(0, 12);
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
      </div>

      <div className="timeline-body">
        <div className="timeline-labels">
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
            style={{ left: `${(state.time / duration) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
