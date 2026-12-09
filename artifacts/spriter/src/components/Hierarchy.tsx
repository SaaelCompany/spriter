import { Bone, Image as ImageIcon } from "lucide-react";
import { boneChildren } from "../engine/bones";
import { useStore } from "../store";
import type { Bone as BoneType } from "../types";

export function Hierarchy({ embedded = false }: { embedded?: boolean }) {
  const { state, dispatch } = useStore();
  const layerId = state.project.activeLayerId;
  const layerBones = state.project.bones.filter((b) => b.layerId === layerId);
  const displayRoots = layerBones.filter(
    (b) => !b.parentId || !layerBones.some((x) => x.id === b.parentId),
  );

  const body = (
    <>
      <div className="panel-section">
        <div className="section-title">
          Кости ·{" "}
          {state.project.layers.find((l) => l.id === layerId)?.name ?? "слой"}
        </div>
        <div className="tree">
          {displayRoots.map((b) => (
            <BoneNode key={b.id} bone={b} depth={0} layerBones={layerBones} />
          ))}
          {!displayRoots.length && (
            <div className="muted tiny">Нет костей на этом слое</div>
          )}
        </div>
      </div>

      <div className="panel-section">
        <div className="section-title">Спрайты слоя</div>
        <ul className="flat-list">
          {state.project.sprites
            .filter((s) => s.layerId === layerId)
            .slice()
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((s) => (
              <li key={s.id}>
                <button
                  className={`tree-item ${
                    state.selection?.kind === "sprite" &&
                    state.selection.id === s.id
                      ? "active"
                      : ""
                  }`}
                  onClick={() =>
                    dispatch({
                      type: "SELECT",
                      selection: { kind: "sprite", id: s.id },
                    })
                  }
                >
                  <ImageIcon size={13} />
                  <span>{s.name}</span>
                </button>
              </li>
            ))}
          {!state.project.sprites.some((s) => s.layerId === layerId) && (
            <li className="muted tiny">Нет спрайтов на слое</li>
          )}
        </ul>
      </div>

      <div className="panel-section">
        <div className="section-title row">
          <span>Анимации</span>
          <button
            className="text-btn"
            onClick={() => dispatch({ type: "ADD_ANIMATION" })}
          >
            +
          </button>
        </div>
        <ul className="flat-list">
          {state.project.animations.map((a) => (
            <li key={a.id}>
              <button
                className={`tree-item ${
                  state.playMode === "animation" &&
                  state.project.activeAnimationId === a.id
                    ? "active"
                    : ""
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
    </>
  );

  if (embedded) return <div className="panel-body">{body}</div>;
  return (
    <aside className="panel hierarchy">
      <div className="panel-head">
        <h2>Иерархия</h2>
      </div>
      {body}
    </aside>
  );
}

function BoneNode({
  bone,
  depth,
  layerBones,
}: {
  bone: BoneType;
  depth: number;
  layerBones: BoneType[];
}) {
  const { state, dispatch } = useStore();
  const kids = boneChildren(layerBones, bone.id);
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
        <BoneNode
          key={c.id}
          bone={c}
          depth={depth + 1}
          layerBones={layerBones}
        />
      ))}
    </div>
  );
}
