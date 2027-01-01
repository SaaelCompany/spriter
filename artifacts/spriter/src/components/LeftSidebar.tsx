import { Film, Layers, ListTree, Plus } from "lucide-react";
import { primaryBoneId } from "../engine/selection";
import { useStore } from "../store";
import { Hierarchy } from "./Hierarchy";
import { LayersPanel } from "./LayersPanel";
import { MontagePanel } from "./MontagePanel";

export function LeftSidebar() {
  const { state, dispatch } = useStore();

  return (
    <aside className="panel hierarchy">
      <div className="panel-head">
        <div className="side-tabs">
          <button
            className={`side-tab ${state.leftTab === "hierarchy" ? "active" : ""}`}
            onClick={() => dispatch({ type: "SET_LEFT_TAB", tab: "hierarchy" })}
            title="Иерархия"
          >
            <ListTree size={14} /> Кости
          </button>
          <button
            className={`side-tab ${state.leftTab === "layers" ? "active" : ""}`}
            onClick={() => dispatch({ type: "SET_LEFT_TAB", tab: "layers" })}
            title="Слои"
          >
            <Layers size={14} /> Слои
          </button>
          <button
            className={`side-tab ${state.leftTab === "montage" ? "active" : ""}`}
            onClick={() => dispatch({ type: "SET_LEFT_TAB", tab: "montage" })}
            title="Мультик"
          >
            <Film size={14} /> Мультик
          </button>
        </div>
        {state.leftTab === "hierarchy" && (
          <button
            className="icon-btn"
            title="Спрайт на выбранную кость"
            onClick={() =>
              dispatch({
                type: "ADD_SPRITE",
                boneId: primaryBoneId(state.selection),
              })
            }
          >
            <Plus size={14} />
          </button>
        )}
      </div>
      {state.leftTab === "hierarchy" && <Hierarchy embedded />}
      {state.leftTab === "layers" && <LayersPanel />}
      {state.leftTab === "montage" && <MontagePanel />}
    </aside>
  );
}
