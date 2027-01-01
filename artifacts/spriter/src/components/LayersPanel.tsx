import { Eye, EyeOff, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { useStore } from "../store";

export function LayersPanel() {
  const { state, dispatch } = useStore();
  const layers = [...state.project.layers].sort((a, b) => b.order - a.order);

  return (
    <div className="panel-body">
      <div className="panel-section">
        <div className="section-title row">
          <span>Слои</span>
          <button
            className="text-btn"
            title="Новый слой персонажа"
            onClick={() => dispatch({ type: "ADD_LAYER" })}
          >
            <Plus size={14} />
          </button>
        </div>
        <p className="muted tiny pad-x">
          Один персонаж — один слой. Фон держите внизу списка.
        </p>
        <ul className="flat-list layer-list">
          {layers.map((layer) => {
            const active = state.project.activeLayerId === layer.id;
            const count =
              state.project.bones.filter((b) => b.layerId === layer.id).length +
              state.project.sprites.filter((s) => s.layerId === layer.id).length;
            return (
              <li key={layer.id}>
                <div className={`layer-row ${active ? "active" : ""}`}>
                  <button
                    className="layer-main"
                    onClick={() =>
                      dispatch({ type: "SET_ACTIVE_LAYER", id: layer.id })
                    }
                  >
                    <span className="layer-name">
                      {layer.name}
                      {layer.kind === "background" ? " · фон" : ""}
                    </span>
                    <span className="muted tiny">{count}</span>
                  </button>
                  <button
                    className="icon-btn tiny-btn"
                    title="Видимость"
                    onClick={() =>
                      dispatch({
                        type: "UPDATE_LAYER",
                        id: layer.id,
                        patch: { visible: !layer.visible },
                      })
                    }
                  >
                    {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button
                    className="icon-btn tiny-btn"
                    title="Блокировка"
                    onClick={() =>
                      dispatch({
                        type: "UPDATE_LAYER",
                        id: layer.id,
                        patch: { locked: !layer.locked },
                      })
                    }
                  >
                    {layer.locked ? <Lock size={13} /> : <LockOpen size={13} />}
                  </button>
                  <button
                    className="icon-btn tiny-btn"
                    title="Выше"
                    onClick={() =>
                      dispatch({ type: "MOVE_LAYER", id: layer.id, direction: 1 })
                    }
                  >
                    ↑
                  </button>
                  <button
                    className="icon-btn tiny-btn"
                    title="Ниже"
                    onClick={() =>
                      dispatch({
                        type: "MOVE_LAYER",
                        id: layer.id,
                        direction: -1,
                      })
                    }
                  >
                    ↓
                  </button>
                  <button
                    className="icon-btn tiny-btn"
                    title="Удалить слой"
                    onClick={() =>
                      dispatch({ type: "DELETE_LAYER", id: layer.id })
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                {active && (
                  <div className="layer-edit">
                    <input
                      value={layer.name}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_LAYER",
                          id: layer.id,
                          patch: { name: e.target.value },
                        })
                      }
                    />
                    <label className="chk">
                      Прозр.
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={layer.opacity}
                        onChange={(e) =>
                          dispatch({
                            type: "UPDATE_LAYER",
                            id: layer.id,
                            patch: { opacity: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
