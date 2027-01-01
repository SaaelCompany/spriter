import { getBoneLocal } from "../engine/bones";
import { selectionItems } from "../engine/selection";
import { useActiveAnimation, useStore } from "../store";
import { CameraPanel } from "./CameraPanel";

export function Inspector() {
  const { state, dispatch } = useStore();
  const anim = useActiveAnimation();
  const sel = state.selection;

  if (!sel || sel.kind === "camera") {
    return (
      <aside className="panel inspector">
        {!sel && (
          <>
            <div className="panel-head">
              <h2>Инспектор</h2>
            </div>
            <p className="muted pad">Выберите кость, спрайт или камеру</p>
          </>
        )}
        <CameraPanel />
        <AnimSettings />
      </aside>
    );
  }

  if (sel.kind === "multi") {
    const items = selectionItems(sel);
    const bones = items.filter((i) => i.kind === "bone").length;
    const sprites = items.filter((i) => i.kind === "sprite").length;
    return (
      <aside className="panel inspector">
        <div className="panel-head">
          <h2>Выделение</h2>
        </div>
        <p className="muted pad">
          {items.length} объект(ов): {bones} кост., {sprites} спрайт.
        </p>
        <p className="muted pad tiny">
          Перетащите любой выделенный объект на холсте, чтобы сдвинуть всю группу.
        </p>
        <CameraPanel />
        <AnimSettings />
      </aside>
    );
  }

  if (sel.kind === "bone") {
    const bone = state.project.bones.find((b) => b.id === sel.id);
    if (!bone) return null;
    const local = getBoneLocal(bone, anim, state.time, state.mode === "animate");
    const isSetup = state.mode === "setup";

    const setNum = (field: keyof typeof local, value: number) => {
      if (isSetup) {
        dispatch({ type: "UPDATE_BONE", id: bone.id, patch: {}, rest: { [field]: value } });
      } else {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          animate: { ...local, [field]: value },
        });
      }
    };

    return (
      <aside className="panel inspector">
        <div className="panel-head">
          <h2>Кость</h2>
        </div>
        <label className="field">
          Имя
          <input
            value={bone.name}
            onChange={(e) =>
              dispatch({ type: "UPDATE_BONE", id: bone.id, patch: { name: e.target.value } })
            }
          />
        </label>
        <label className="field">
          Слой
          <select
            value={bone.layerId}
            onChange={(e) =>
              dispatch({
                type: "UPDATE_BONE",
                id: bone.id,
                patch: { layerId: e.target.value },
              })
            }
          >
            {state.project.layers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Длина
          <input
            type="number"
            value={Math.round(bone.length)}
            onChange={(e) =>
              dispatch({
                type: "UPDATE_BONE",
                id: bone.id,
                patch: { length: Number(e.target.value) },
              })
            }
          />
        </label>
        <div className="field-grid">
          <Num label="X" value={local.x} onChange={(v) => setNum("x", v)} />
          <Num label="Y" value={local.y} onChange={(v) => setNum("y", v)} />
          <Num label="Угол" value={local.rotation} onChange={(v) => setNum("rotation", v)} />
          <Num label="Scale X" value={local.scaleX} step={0.05} onChange={(v) => setNum("scaleX", v)} />
          <Num label="Scale Y" value={local.scaleY} step={0.05} onChange={(v) => setNum("scaleY", v)} />
        </div>
        <label className="field">
          Цвет
          <input
            type="color"
            value={bone.color}
            onChange={(e) =>
              dispatch({ type: "UPDATE_BONE", id: bone.id, patch: { color: e.target.value } })
            }
          />
        </label>
        <div className="panel-section">
          <button
            className="chip"
            onClick={() =>
              dispatch({ type: "SELECT", selection: { kind: "camera" } })
            }
          >
            Открыть камеру
          </button>
        </div>
        <AnimSettings />
      </aside>
    );
  }

  const sprite = state.project.sprites.find((s) => s.id === sel.id);
  if (!sprite) return null;

  return (
    <aside className="panel inspector">
      <div className="panel-head">
        <h2>Спрайт</h2>
      </div>
      <label className="field">
        Имя
        <input
          value={sprite.name}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: { name: e.target.value },
            })
          }
        />
      </label>
      <label className="field">
        Слой
        <select
          value={sprite.layerId}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: { layerId: e.target.value },
            })
          }
        >
          {state.project.layers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Кость
        <select
          value={sprite.boneId ?? ""}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: { boneId: e.target.value || null },
            })
          }
        >
          <option value="">— мир —</option>
          {state.project.bones.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <div className="field-grid">
        <Num
          label="X"
          value={sprite.local.x}
          onChange={(v) =>
            dispatch({ type: "UPDATE_SPRITE", id: sprite.id, patch: {}, local: { x: v } })
          }
        />
        <Num
          label="Y"
          value={sprite.local.y}
          onChange={(v) =>
            dispatch({ type: "UPDATE_SPRITE", id: sprite.id, patch: {}, local: { y: v } })
          }
        />
        <Num
          label="Угол"
          value={sprite.local.rotation}
          onChange={(v) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: {},
              local: { rotation: v },
            })
          }
        />
        <Num
          label="Ширина"
          value={sprite.width}
          onChange={(v) =>
            dispatch({ type: "UPDATE_SPRITE", id: sprite.id, patch: { width: v } })
          }
        />
        <Num
          label="Высота"
          value={sprite.height}
          onChange={(v) =>
            dispatch({ type: "UPDATE_SPRITE", id: sprite.id, patch: { height: v } })
          }
        />
        <Num
          label="Z"
          value={sprite.zIndex}
          onChange={(v) =>
            dispatch({ type: "UPDATE_SPRITE", id: sprite.id, patch: { zIndex: v } })
          }
        />
      </div>
      <label className="field">
        Заливка
        <input
          type="color"
          value={sprite.fill.startsWith("#") ? sprite.fill : "#7eb8a4"}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: { fill: e.target.value },
            })
          }
        />
      </label>
      <label className="chk block">
        <input
          type="checkbox"
          checked={sprite.visible}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_SPRITE",
              id: sprite.id,
              patch: { visible: e.target.checked },
            })
          }
        />
        Видимый
      </label>
      <div className="panel-section">
        <button
          className="chip"
          onClick={() =>
            dispatch({ type: "SELECT", selection: { kind: "camera" } })
          }
        >
          Открыть камеру
        </button>
      </div>
      <AnimSettings />
    </aside>
  );
}

function AnimSettings() {
  const { state, dispatch } = useStore();
  const anim = useActiveAnimation();
  const nearEvents = (anim.events ?? [])
    .filter((e) => Math.abs(e.time - state.time) < 400)
    .slice(0, 6);
  return (
    <div className="panel-section">
      <div className="section-title">Анимация</div>
      <label className="field">
        Название
        <input
          value={anim.name}
          onChange={(e) =>
            dispatch({
              type: "RENAME_ANIMATION",
              id: anim.id,
              name: e.target.value,
            })
          }
        />
      </label>
      <label className="chk block">
        <input
          type="checkbox"
          checked={anim.loop}
          onChange={(e) =>
            dispatch({
              type: "PATCH_ANIMATION",
              id: anim.id,
              patch: { loop: e.target.checked },
            })
          }
        />
        Зациклить
      </label>

      <div className="section-title">Аудиоклипы</div>
      {(anim.audioClips ?? []).length === 0 && (
        <p className="muted pad tiny">Импорт Mic → клип на таймлайне</p>
      )}
      {(anim.audioClips ?? []).map((clip) => (
        <div key={clip.id} className="audio-clip-row">
          <button
            className="chip mini"
            onClick={() => dispatch({ type: "SET_TIME", time: clip.startTime })}
          >
            {clip.name}
          </button>
          <label className="field-inline">
            Vol
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={clip.volume}
              onChange={(e) =>
                dispatch({
                  type: "UPDATE_AUDIO_CLIP",
                  id: clip.id,
                  target: "animation",
                  patch: { volume: Number(e.target.value) },
                })
              }
            />
          </label>
          <label className="chk">
            <input
              type="checkbox"
              checked={clip.muted}
              onChange={(e) =>
                dispatch({
                  type: "UPDATE_AUDIO_CLIP",
                  id: clip.id,
                  target: "animation",
                  patch: { muted: e.target.checked },
                })
              }
            />
            Mute
          </label>
          <button
            className="chip mini"
            onClick={() =>
              dispatch({
                type: "DELETE_AUDIO_CLIP",
                id: clip.id,
                target: "animation",
              })
            }
          >
            ×
          </button>
        </div>
      ))}

      <div className="section-title">События у playhead</div>
      {!nearEvents.length && (
        <p className="muted pad tiny">Lipsync / маркеры рядом с курсором</p>
      )}
      {nearEvents.map((ev) => (
        <div key={ev.id} className="audio-clip-row">
          <button
            className="chip mini"
            onClick={() => dispatch({ type: "SET_TIME", time: ev.time })}
          >
            {ev.kind === "lipsync" ? "Lipsync" : "Маркер"}: {ev.name}
          </button>
          <span className="muted tiny">{(ev.time / 1000).toFixed(2)}s</span>
          <button
            className="chip mini"
            onClick={() => dispatch({ type: "DELETE_EVENT", id: ev.id })}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Number(value.toFixed(2)) : 0}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
