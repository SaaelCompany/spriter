import { Bone, GripVertical, Image as ImageIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { boneChildren } from "../engine/bones";
import { isItemSelected, toggleSelectionItem } from "../engine/selection";
import { useStore } from "../store";
import type { Bone as BoneType } from "../types";

export function Hierarchy({ embedded = false }: { embedded?: boolean }) {
  const { state, dispatch } = useStore();
  const layerId = state.project.activeLayerId;
  const layerBones = state.project.bones.filter((b) => b.layerId === layerId);
  const displayRoots = layerBones.filter(
    (b) => !b.parentId || !layerBones.some((x) => x.id === b.parentId),
  );
  const layerSprites = useMemo(
    () =>
      state.project.sprites
        .filter((s) => s.layerId === layerId)
        .slice()
        .sort((a, b) => b.zIndex - a.zIndex),
    [state.project.sprites, layerId],
  );
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const reorder = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const ids = layerSprites.map((s) => s.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, fromId);
    dispatch({ type: "REORDER_SPRITES", layerId, orderedIds: ids });
  };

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
        <div className="section-title">Спрайты слоя · Z</div>
        <p className="muted tiny pad-x">
          Верх списка — ближе к зрителю. Перетащите строку, чтобы сменить порядок.
        </p>
        <ul className="flat-list sprite-z-list">
          {layerSprites.map((s) => {
            const active = isItemSelected(state.selection, "sprite", s.id);
            return (
              <li
                key={s.id}
                className={`sprite-z-row ${dragId === s.id ? "dragging" : ""} ${
                  overId === s.id && dragId !== s.id ? "drop-target" : ""
                }`}
                draggable
                onDragStart={(e) => {
                  setDragId(s.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", s.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (overId !== s.id) setOverId(s.id);
                }}
                onDragLeave={() => {
                  if (overId === s.id) setOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("text/plain") || dragId;
                  if (from) reorder(from, s.id);
                  setDragId(null);
                  setOverId(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
              >
                <span className="drag-grip" title="Перетащить">
                  <GripVertical size={13} />
                </span>
                <button
                  className={`tree-item ${active ? "active" : ""}`}
                  onClick={(e) =>
                    dispatch({
                      type: "SELECT",
                      selection: e.shiftKey
                        ? toggleSelectionItem(state.selection, {
                            kind: "sprite",
                            id: s.id,
                          })
                        : { kind: "sprite", id: s.id },
                    })
                  }
                >
                  <ImageIcon size={13} />
                  <span>{s.name}</span>
                  <span className="muted tiny z-badge">z {s.zIndex}</span>
                </button>
              </li>
            );
          })}
          {!layerSprites.length && (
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
  const active = isItemSelected(state.selection, "bone", bone.id);

  return (
    <div>
      <button
        className={`tree-item ${active ? "active" : ""}`}
        style={{ paddingLeft: 8 + depth * 12 }}
        onClick={(e) =>
          dispatch({
            type: "SELECT",
            selection: e.shiftKey
              ? toggleSelectionItem(state.selection, {
                  kind: "bone",
                  id: bone.id,
                })
              : { kind: "bone", id: bone.id },
          })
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
