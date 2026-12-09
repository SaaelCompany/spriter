import {
  Bone,
  Download,
  FolderOpen,
  Grid3x3,
  Hand,
  ImagePlus,
  Image as ImageIcon,
  Mic,
  MousePointer2,
  Redo2,
  RotateCcw,
  Scaling,
  SquareDashedMousePointer,
  Undo2,
  Wand2,
  Camera,
  Eye,
  Layers,
} from "lucide-react";
import { useRef } from "react";
import { readAudioFile } from "../engine/audio";
import { createEmptyProject } from "../engine/sample";
import { useStore } from "../store";
import type { Tool } from "../types";

export function Toolbar() {
  const { state, dispatch, downloadProject, loadProjectFile } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const setTool = (tool: Tool) => dispatch({ type: "SET_TOOL", tool });

  return (
    <header className="toolbar">
      <div className="brand">
        <span className="brand-mark">BoneToon</span>
        <input
          className="project-name"
          value={state.project.name}
          onChange={(e) =>
            dispatch({ type: "RENAME_PROJECT", name: e.target.value })
          }
        />
      </div>

      <div className="tool-group">
        <ToolBtn
          active={state.tool === "select"}
          onClick={() => setTool("select")}
          tip="Выделение — клик по кости/спрайту (S)"
        >
          <MousePointer2 size={16} />
        </ToolBtn>
        <ToolBtn
          active={state.tool === "marquee"}
          onClick={() => setTool("marquee")}
          tip="Рамка выделения — тяните прямоугольник (M)"
        >
          <SquareDashedMousePointer size={16} />
        </ToolBtn>
        <ToolBtn active={state.tool === "rotate"} onClick={() => setTool("rotate")} tip="Поворот (R)">
          <RotateCcw size={16} />
        </ToolBtn>
        <ToolBtn active={state.tool === "scale"} onClick={() => setTool("scale")} tip="Масштаб (T)">
          <Scaling size={16} />
        </ToolBtn>
        <ToolBtn active={state.tool === "addBone"} onClick={() => setTool("addBone")} tip="Кость (B)">
          <Bone size={16} />
        </ToolBtn>
        <ToolBtn active={state.tool === "ik"} onClick={() => setTool("ik")} tip="IK (I)">
          <Wand2 size={16} />
        </ToolBtn>
        <ToolBtn active={state.tool === "pan"} onClick={() => setTool("pan")} tip="Панорама (H)">
          <Hand size={16} />
        </ToolBtn>
      </div>

      <div className="tool-group">
        <button
          className={`chip ${state.mode === "setup" ? "active" : ""}`}
          onClick={() => dispatch({ type: "SET_MODE", mode: "setup" })}
        >
          Скелет
        </button>
        <button
          className={`chip ${state.mode === "animate" ? "active" : ""}`}
          onClick={() => dispatch({ type: "SET_MODE", mode: "animate" })}
        >
          Анимация
        </button>
      </div>

      <div className="tool-group">
        <ToolBtn
          active={state.showGrid}
          onClick={() => dispatch({ type: "TOGGLE", key: "showGrid" })}
          tip="Сетка (G)"
        >
          <Grid3x3 size={16} />
        </ToolBtn>
        <ToolBtn
          active={state.showBones}
          onClick={() => dispatch({ type: "TOGGLE", key: "showBones" })}
          tip="Кости"
        >
          <Layers size={16} />
        </ToolBtn>
        <ToolBtn
          active={state.showCamera}
          onClick={() => dispatch({ type: "TOGGLE", key: "showCamera" })}
          tip="Рамка камеры"
        >
          <Camera size={16} />
        </ToolBtn>
        <button
          className={`chip ${state.cameraCrop ? "active" : ""}`}
          title="Обрезка камеры (Shift+C)"
          onClick={() => dispatch({ type: "TOGGLE", key: "cameraCrop" })}
        >
          Обрезка
        </button>
        <button
          className={`chip ${state.selection?.kind === "camera" ? "active" : ""}`}
          title="Выбрать камеру (C)"
          onClick={() =>
            dispatch({ type: "SELECT", selection: { kind: "camera" } })
          }
        >
          Камера
        </button>
        <ToolBtn
          active={state.onionSkin}
          onClick={() => dispatch({ type: "TOGGLE", key: "onionSkin" })}
          tip="Onion Skin (O)"
        >
          <Eye size={16} />
        </ToolBtn>
      </div>

      <div className="tool-group grow-end">
        <ToolBtn onClick={() => dispatch({ type: "UNDO" })} tip="Отмена">
          <Undo2 size={16} />
        </ToolBtn>
        <ToolBtn onClick={() => dispatch({ type: "REDO" })} tip="Повтор">
          <Redo2 size={16} />
        </ToolBtn>
        <ToolBtn onClick={() => imageRef.current?.click()} tip="Импорт спрайта">
          <ImagePlus size={16} />
        </ToolBtn>
        <ToolBtn onClick={() => bgRef.current?.click()} tip="Добавить фон">
          <ImageIcon size={16} />
        </ToolBtn>
        <ToolBtn onClick={() => audioRef.current?.click()} tip="Импорт аудио">
          <Mic size={16} />
        </ToolBtn>
        <ToolBtn
          active={state.leftTab === "layers"}
          onClick={() => dispatch({ type: "SET_LEFT_TAB", tab: "layers" })}
          tip="Слои"
        >
          <Layers size={16} />
        </ToolBtn>
        <ToolBtn onClick={() => fileRef.current?.click()} tip="Открыть проект">
          <FolderOpen size={16} />
        </ToolBtn>
        <ToolBtn onClick={downloadProject} tip="Сохранить JSON">
          <Download size={16} />
        </ToolBtn>
        <button
          className="chip"
          onClick={() =>
            dispatch({ type: "SET_PROJECT", project: createEmptyProject() })
          }
        >
          Новый
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json,.bonetoon.json"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) await loadProjectFile(file);
          e.target.value = "";
        }}
      />
      <input
        ref={imageRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const dataUrl = await readFile(file);
          const dims = await imageSize(dataUrl);
          dispatch({
            type: "ADD_IMAGE",
            name: file.name.replace(/\.[^.]+$/, ""),
            dataUrl,
            width: dims.w,
            height: dims.h,
            spriteId:
              state.selection?.kind === "sprite" ? state.selection.id : undefined,
          });
          e.target.value = "";
        }}
      />
      <input
        ref={bgRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const dataUrl = await readFile(file);
          const dims = await imageSize(dataUrl);
          dispatch({
            type: "ADD_IMAGE",
            name: file.name.replace(/\.[^.]+$/, "") || "Фон",
            dataUrl,
            width: dims.w,
            height: dims.h,
            asBackground: true,
          });
          dispatch({ type: "SET_LEFT_TAB", tab: "layers" });
          e.target.value = "";
        }}
      />
      <input
        ref={audioRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const asset = await readAudioFile(file);
            dispatch({ type: "ADD_AUDIO_ASSET", asset, placeOnTimeline: true });
          } catch (err) {
            console.error(err);
          }
          e.target.value = "";
        }}
      />
    </header>
  );
}

function ToolBtn({
  children,
  active,
  onClick,
  tip,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  tip: string;
}) {
  return (
    <button
      className={`icon-btn ${active ? "active" : ""}`}
      title={tip}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function imageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = reject;
    img.src = dataUrl;
  });
}
