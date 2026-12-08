import { Bone, Image as ImageIcon, Plus } from "lucide-react";
import { boneChildren } from "../engine/bones";
import { useStore } from "../store";
import type { Bone as BoneType } from "../types";

export function Hierarchy() {
  const { state, dispatch } = useStore();
  const roots = boneChildren(state.project.bones, null);

  return (
    <aside className="panel hierarchy">
      <div className="panel-head">
        <h2>Иерархия</h2>
        <button
          className="icon-btn"
          title="Спрайт на выбранную кость"
          onClick={() =>
            dispatch({
              type: "ADD_SPRITE",
              boneId: state.selection?.kind === "bone" ? state.selection.id : null,
            })
          }
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="panel-section">
        <div className="section-title">Кости</div>
        <div className="tree">
          {roots.map((b) => (
            <BoneNode key={b.id} bone={b} depth={0} />
          ))}
        </div>
      </div>

      <div className="panel-section">
        <div className="section-title">Спрайты</div>
        <ul className="flat-list">
          {state.project.sprites
            .slice()
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((s) => (
              <li key={s.id}>
                <button
                  className={`tree-item ${
                    state.selection?.kind === "sprite" && state.selection.id === s.id
                      ? "active"
                      : ""
                  }`}
                  onClick={() =>
                    dispatch({ type: "SELECT", selection: { kind: "sprite", id: s.id } })
                  }
                >
                  <ImageIcon size={13} />
                  <span>{s.name}</span>
                </button>
              </li>
            ))}
          {!state.project.sprites.length && (
            <li className="muted tiny">Загрузите картинку или добавьте спрайт</li>
          )}
        </ul>
      </div>

      <div className="panel-section">
        <div className="section-title row">
          <span>Анимации</span>
          <button className="text-btn" onClick={() => dispatch({ type: "ADD_ANIMATION" })}>
            +
          </button>
        </div>
        <ul className="flat-list">
          {state.project.animations.map((a) => (
            <li key={a.id}>
              <button
                className={`tree-item ${
                  state.project.activeAnimationId === a.id ? "active" : ""
                }`}
                onClick={() => dispatch({ type: "SET_ANIMATION", id: a.id })}
              >
                <Bone size={13} />
                <span>{a.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

function BoneNode({ bone, depth }: { bone: BoneType; depth: number }) {
  const { state, dispatch } = useStore();
  const kids = boneChildren(state.project.bones, bone.id);
  const active =
    state.selection?.kind === "bone" && state.selection.id === bone.id;

  return (
    <div>
      <button
        className={`tree-item ${active ? "active" : ""}`}
        style={{ paddingLeft: 8 + depth * 12 }}
        onClick={() =>
          dispatch({ type: "SELECT", selection: { kind: "bone", id: bone.id } })
        }
      >
        <span className="swatch" style={{ background: bone.color }} />
        <span>{bone.name}</span>
      </button>
      {kids.map((c) => (
        <BoneNode key={c.id} bone={c} depth={depth + 1} />
      ))}
    </div>
  );
}
