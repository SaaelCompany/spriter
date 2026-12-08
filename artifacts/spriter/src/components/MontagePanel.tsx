import { Film, Plus, Trash2 } from "lucide-react";
import {
  compositionDuration,
  getActiveComposition,
} from "../engine/composition";
import { useStore } from "../store";

export function MontagePanel() {
  const { state, dispatch } = useStore();
  const comp = getActiveComposition(state.project);
  const total = compositionDuration(state.project, comp);

  return (
    <div className="panel-body">
      <div className="panel-section">
        <div className="section-title row">
          <span>Клипы (библиотека)</span>
          <button
            className="text-btn"
            onClick={() => dispatch({ type: "ADD_ANIMATION" })}
          >
            <Plus size={14} />
          </button>
        </div>
        <p className="muted tiny pad-x">
          Соберите короткие анимации, затем добавьте их в мультик.
        </p>
        <ul className="flat-list">
          {state.project.animations.map((a) => (
            <li key={a.id} className="clip-lib-row">
              <button
                className={`tree-item ${
                  state.playMode === "animation" &&
                  state.project.activeAnimationId === a.id
                    ? "active"
                    : ""
                }`}
                onClick={() => dispatch({ type: "SET_ANIMATION", id: a.id })}
              >
                <Film size={13} />
                <span>{a.name}</span>
                <span className="muted tiny">{(a.duration / 1000).toFixed(1)}с</span>
              </button>
              <button
                className="chip mini"
                title="Добавить в мультик"
                onClick={() =>
                  dispatch({ type: "ADD_CLIP", animationId: a.id })
                }
              >
                + в мультик
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="panel-section">
        <div className="section-title row">
          <span>Мультики</span>
          <button
            className="text-btn"
            onClick={() => dispatch({ type: "ADD_COMPOSITION" })}
          >
            <Plus size={14} />
          </button>
        </div>
        <ul className="flat-list">
          {state.project.compositions.map((c) => (
            <li key={c.id}>
              <button
                className={`tree-item ${
                  state.project.activeCompositionId === c.id &&
                  state.playMode === "composition"
                    ? "active"
                    : ""
                }`}
                onClick={() => dispatch({ type: "SET_COMPOSITION", id: c.id })}
              >
                <Film size={13} />
                <span>{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="panel-section">
        <div className="section-title">Сборка: {comp.name}</div>
        <label className="field">
          Название
          <input
            value={comp.name}
            onChange={(e) =>
              dispatch({
                type: "RENAME_COMPOSITION",
                id: comp.id,
                name: e.target.value,
              })
            }
          />
        </label>
        <label className="chk block">
          <input
            type="checkbox"
            checked={comp.loop}
            onChange={(e) =>
              dispatch({
                type: "PATCH_COMPOSITION",
                id: comp.id,
                patch: { loop: e.target.checked },
              })
            }
          />
          Зациклить мультик
        </label>
        <p className="muted tiny pad-x">
          Длительность: {(total / 1000).toFixed(2)}с · {comp.clips.length} сцен
        </p>
        <ol className="montage-clips">
          {comp.clips.map((clip, i) => {
            const anim = state.project.animations.find(
              (a) => a.id === clip.animationId,
            );
            return (
              <li key={clip.id} className="montage-clip">
                <span className="clip-index">{i + 1}</span>
                <span className="clip-title">{anim?.name ?? "—"}</span>
                <span className="muted tiny">
                  {((anim?.duration ?? 0) / 1000).toFixed(1)}с
                </span>
                <button
                  className="icon-btn tiny-btn"
                  onClick={() =>
                    dispatch({
                      type: "MOVE_CLIP",
                      clipId: clip.id,
                      direction: -1,
                    })
                  }
                >
                  ↑
                </button>
                <button
                  className="icon-btn tiny-btn"
                  onClick={() =>
                    dispatch({
                      type: "MOVE_CLIP",
                      clipId: clip.id,
                      direction: 1,
                    })
                  }
                >
                  ↓
                </button>
                <button
                  className="icon-btn tiny-btn"
                  onClick={() =>
                    dispatch({ type: "REMOVE_CLIP", clipId: clip.id })
                  }
                >
                  <Trash2 size={13} />
                </button>
              </li>
            );
          })}
        </ol>
        <div className="montage-actions">
          <button
            className="chip"
            onClick={() =>
              dispatch({ type: "SET_PLAY_MODE", playMode: "composition" })
            }
          >
            Режим мультика
          </button>
          <button
            className="chip active"
            onClick={() => dispatch({ type: "BAKE_COMPOSITION" })}
          >
            Собрать в одну анимацию
          </button>
        </div>
      </div>
    </div>
  );
}
