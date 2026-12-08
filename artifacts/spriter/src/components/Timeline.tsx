import {
  Pause,
  Play,
  SkipBack,
  Diamond,
} from "lucide-react";
import { useMemo, useRef } from "react";
import { useActiveAnimation, useStore } from "../store";

export function Timeline() {
  const { state, dispatch } = useStore();
  const anim = useActiveAnimation();
  const trackRef = useRef<HTMLDivElement>(null);

  const tracks = useMemo(() => {
    const rows: { id: string; name: string; times: number[]; kind: "bone" | "sprite" }[] = [];
    for (const bone of state.project.bones) {
      const keys = anim.boneTracks[bone.id] ?? [];
      if (!keys.length && state.selection?.kind === "bone" && state.selection.id !== bone.id) {
        continue;
      }
      if (keys.length || (state.selection?.kind === "bone" && state.selection.id === bone.id)) {
        rows.push({
          id: bone.id,
          name: bone.name,
          times: keys.map((k) => k.time),
          kind: "bone",
        });
      }
    }
    // Always show selected bone even without keys
    if (state.selection?.kind === "bone" && !rows.some((r) => r.id === state.selection!.id)) {
      const bone = state.project.bones.find((b) => b.id === state.selection!.id);
      if (bone) rows.unshift({ id: bone.id, name: bone.name, times: [], kind: "bone" });
    }
    // Limit clutter: prefer bones with keys, max 12
    const withKeys = rows.filter((r) => r.times.length);
    const selected = rows.filter((r) => r.id === state.selection?.id);
    const merged = [...selected, ...withKeys.filter((r) => r.id !== state.selection?.id)].slice(0, 12);
    return merged.length ? merged : rows.slice(0, 8);
  }, [anim, state.project.bones, state.selection]);

  const scrub = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const t = ((clientX - rect.left) / rect.width) * anim.duration;
    dispatch({ type: "SET_TIME", time: Math.max(0, Math.min(anim.duration, t)) });
  };

  return (
    <div className="timeline">
      <div className="timeline-transport">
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
          disabled={state.selection?.kind !== "bone" || state.mode !== "animate"}
          onClick={() => dispatch({ type: "INSERT_BONE_KEY" })}
        >
          <Diamond size={16} />
        </button>
        <label className="chk">
          <input
            type="checkbox"
            checked={state.autoKey}
            onChange={() => dispatch({ type: "TOGGLE", key: "autoKey" })}
          />
          Auto-Key
        </label>
        <div className="time-readout">
          <span>{(state.time / 1000).toFixed(2)}s</span>
          <span className="muted">/ {(anim.duration / 1000).toFixed(2)}s</span>
        </div>
        <label className="field-inline">
          Длит.
          <input
            type="number"
            min={100}
            step={100}
            value={anim.duration}
            onChange={(e) =>
              dispatch({ type: "SET_DURATION", duration: Number(e.target.value) })
            }
          />
          мс
        </label>
      </div>

      <div className="timeline-body">
        <div className="timeline-labels">
          {tracks.map((t) => (
            <div
              key={t.id}
              className={`tl-label ${state.selection?.id === t.id ? "active" : ""}`}
              onClick={() =>
                dispatch({ type: "SELECT", selection: { kind: t.kind, id: t.id } })
              }
            >
              {t.name}
            </div>
          ))}
          {!tracks.length && (
            <div className="tl-label muted">Нет ключей — подвигайте кость</div>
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
              const t = (anim.duration * i) / 8;
              return (
                <span key={i} style={{ left: `${(i / 8) * 100}%` }}>
                  {(t / 1000).toFixed(1)}
                </span>
              );
            })}
          </div>
          {tracks.map((t) => (
            <div key={t.id} className="tl-row">
              {t.times.map((time) => (
                <button
                  key={`${t.id}-${time}`}
                  className="tl-key"
                  style={{ left: `${(time / anim.duration) * 100}%` }}
                  title={`${(time / 1000).toFixed(2)}s`}
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({ type: "SET_TIME", time });
                    dispatch({
                      type: "SELECT",
                      selection: { kind: t.kind, id: t.id },
                    });
                  }}
                />
              ))}
            </div>
          ))}
          <div
            className="tl-playhead"
            style={{ left: `${(state.time / anim.duration) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
