import { useState, useRef } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2, Image, Bone, GripVertical } from "lucide-react";
import { ProjectState, SpriteSlot } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { importImage } from "@/spriter/fileio";
import { getDisplayedBone } from "@/spriter/boneEdit";
import { readAudioFile } from "@/spriter/audio";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
}

function BoneNode({ boneId, state, dispatch, depth }: { boneId: string; state: ProjectState; dispatch: React.Dispatch<Action>; depth: number }) {
  const bone = state.entity.bones.find(b => b.id === boneId);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const children = state.entity.bones.filter(b => b.parentId === boneId);
  const [collapsed, setCollapsed] = useState(false);
  const selected = state.selectedBoneId === boneId;
  if (!bone) return null;

  const handleDblClick = () => { setEditName(bone.name); setEditing(true); };
  const commitRename = () => {
    if (editName.trim()) dispatch({ type: "RENAME_BONE", payload: { id: boneId, name: editName.trim() } });
    setEditing(false);
  };

  return (
    <div>
      <div
        className={`hierarchy-item${selected ? " selected" : ""}`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => dispatch({ type: "SELECT_BONE", payload: boneId })}
        onDoubleClick={handleDblClick}
        data-testid={`bone-item-${boneId}`}
      >
        {children.length > 0 ? (
          <button className="icon-btn" onClick={e => { e.stopPropagation(); setCollapsed(!collapsed); }}>
            {collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
          </button>
        ) : <span style={{ width: 11, display: "inline-block" }} />}
        <span className="bone-dot" style={{ background: bone.color }} />
        {editing ? (
          <input autoFocus className="inline-edit" value={editName}
            onChange={e => setEditName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={e => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setEditing(false); }}
            onClick={e => e.stopPropagation()} />
        ) : <span className="item-label">{bone.name}</span>}
      </div>
      {!collapsed && children.map(c => (
        <BoneNode key={c.id} boneId={c.id} state={state} dispatch={dispatch} depth={depth + 1} />
      ))}
    </div>
  );
}

function SpriteList({ state, dispatch, imageInputRef, setPendingSlotId }: {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
  imageInputRef: React.RefObject<HTMLInputElement | null>;
  setPendingSlotId: (id: string) => void;
}) {
  const dragOverId = useRef<string | null>(null);
  const [dragOverIdState, setDragOverIdState] = useState<string | null>(null);

  // Sort slots by zIndex for display
  const sortedSlots = [...state.entity.spriteSlots].sort((a, b) => a.zIndex - b.zIndex);

  const onDragStart = (e: React.DragEvent, slotId: string) => {
    e.dataTransfer.setData("slotId", slotId);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent, slotId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverId.current !== slotId) {
      dragOverId.current = slotId;
      setDragOverIdState(slotId);
    }
  };

  const onDragLeave = () => {
    dragOverId.current = null;
    setDragOverIdState(null);
  };

  const onDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData("slotId");
    if (!sourceId || sourceId === targetId) { setDragOverIdState(null); return; }

    const newOrder = sortedSlots.map(s => s.id);
    const fromIdx = newOrder.indexOf(sourceId);
    const toIdx = newOrder.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, sourceId);

    dispatch({ type: "REORDER_SLOTS", payload: newOrder });
    dragOverId.current = null;
    setDragOverIdState(null);
  };

  const onDragEnd = () => { dragOverId.current = null; setDragOverIdState(null); };

  return (
    <>
      {sortedSlots.map(slot => {
        const bone = slot.boneId ? state.entity.bones.find(b => b.id === slot.boneId) : null;
        const isDragOver = dragOverIdState === slot.id;
        return (
          <div
            key={slot.id}
            className={`hierarchy-item${state.selectedSlotId === slot.id ? " selected" : ""}${isDragOver ? " drag-over" : ""}`}
            onClick={() => dispatch({ type: "SELECT_SLOT", payload: slot.id })}
            data-testid={`slot-item-${slot.id}`}
            style={{ paddingLeft: "4px", cursor: "grab" }}
            draggable
            onDragStart={e => onDragStart(e, slot.id)}
            onDragOver={e => onDragOver(e, slot.id)}
            onDragLeave={onDragLeave}
            onDrop={e => onDrop(e, slot.id)}
            onDragEnd={onDragEnd}
          >
            <GripVertical size={10} style={{ color: "var(--text-dim)", flexShrink: 0 }} />
            {slot.image
              ? <img src={slot.image} style={{ width: 14, height: 14, objectFit: "cover", borderRadius: 2, flexShrink: 0 }} alt="" />
              : <div style={{ width: 14, height: 14, background: "#2a2a3a", borderRadius: 2, flexShrink: 0, border: "1px solid #333" }} />
            }
            <span className="item-label">{slot.name}</span>
            <span className="item-hint">{bone ? bone.name : "free"}</span>
            <span className="item-hint" style={{ marginLeft: 2, opacity: 0.5 }}>z{slot.zIndex}</span>
            <button
              className="icon-btn"
              title="Import Image"
              onClick={e => {
                e.stopPropagation();
                setPendingSlotId(slot.id);
                imageInputRef.current?.click();
              }}
              style={{ marginLeft: "auto" }}
            >
              <Image size={10} />
            </button>
          </div>
        );
      })}
      {sortedSlots.length === 0 && <div className="empty-hint">No sprites. Add one above.</div>}
    </>
  );
}

export default function HierarchyPanel({ state, dispatch }: Props) {
  const [bonesOpen, setBonesOpen] = useState(true);
  const [spritesOpen, setSpritesOpen] = useState(true);
  const [animsOpen, setAnimsOpen] = useState(true);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const pendingSlotId = useRef<string | null>(null);
  const [audioOpen, setAudioOpen] = useState(true);
  const [scenesOpen, setScenesOpen] = useState(true);

  const rootBones = state.entity.bones.filter(b => b.parentId === null);

  const addBone = () => {
    const parent = state.selectedBoneId ? getDisplayedBone(state, state.selectedBoneId) : undefined;
    dispatch({ type: "ADD_BONE", payload: { parentId: parent?.id ?? null, x: parent ? parent.length : 0, y: 0 } });
  };

  const deleteSelected = () => {
    if (state.selectedBoneId) dispatch({ type: "DELETE_BONE", payload: state.selectedBoneId });
    if (state.selectedSlotId) dispatch({ type: "DELETE_SLOT", payload: state.selectedSlotId });
  };

  const addSlot = () => {
    // Bone is optional — use selected bone if available, otherwise null
    const boneId = state.selectedBoneId ?? null;
    dispatch({ type: "ADD_SLOT", payload: { boneId } });
  };

  const handleImageImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].filter(file => file.type.startsWith("image/"));
    e.target.value = "";
    if (files.length === 0) return;

    const boneId = state.selectedBoneId ?? null;
    const pendingId = pendingSlotId.current;
    pendingSlotId.current = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const base64 = await importImage(file);
        const name = file.name.replace(/\.[^.]+$/, "") || undefined;
        if (i === 0 && pendingId) {
          dispatch({ type: "UPDATE_SLOT", payload: { id: pendingId, image: base64, name } });
        } else {
          dispatch({ type: "ADD_SLOT", payload: { boneId, name, image: base64 } });
        }
      }
    } catch { }
  };

  return (
    <div className="panel hierarchy-panel" data-testid="hierarchy-panel">
      <input ref={imageInputRef} type="file" accept="image/*" multiple onChange={handleImageImport} style={{ display: "none" }} />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        style={{ display: "none" }}
        onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const audio = await readAudioFile(file);
          const id = `audio-${Date.now()}`;
          dispatch({ type: "ADD_AUDIO_ASSET", payload: { id, name: audio.name, dataUrl: audio.dataUrl, duration: audio.duration } });
          dispatch({
            type: "ADD_AUDIO_CLIP",
            payload: {
              target: state.playMode === "scene" ? "scene" : "animation",
              clip: {
                assetId: id,
                name: audio.name,
                start: Math.round(state.currentFrame),
                duration: Math.round(audio.duration * (state.entity.animations.find(a => a.id === state.activeAnimationId)?.fps ?? 12)),
                volume: 1,
                offset: 0,
              },
            },
          });
        }}
      />

      {/* Bones */}
      <div className="panel-section-header" onClick={() => setBonesOpen(!bonesOpen)}>
        {bonesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <Bone size={12} />
        <span>Bones</span>
        <div className="section-actions">
          <button className="icon-btn" title="Add Bone" onClick={e => { e.stopPropagation(); addBone(); }} data-testid="btn-add-bone"><Plus size={11} /></button>
          <button className="icon-btn" title="Delete Selected" onClick={e => { e.stopPropagation(); deleteSelected(); }} data-testid="btn-delete-bone"><Trash2 size={11} /></button>
        </div>
      </div>
      {bonesOpen && (
        <div className="section-content">
          {rootBones.map(b => <BoneNode key={b.id} boneId={b.id} state={state} dispatch={dispatch} depth={0} />)}
          {rootBones.length === 0 && <div className="empty-hint">No bones. Add one above.</div>}
        </div>
      )}

      {/* Sprites */}
      <div className="panel-section-header" onClick={() => setSpritesOpen(!spritesOpen)}>
        {spritesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <Image size={12} />
        <span>Sprites</span>
        <div className="section-actions">
          <button
            className="icon-btn"
            title="Import sprites"
            onClick={e => {
              e.stopPropagation();
              pendingSlotId.current = null;
              imageInputRef.current?.click();
            }}
            data-testid="btn-import-slots"
          >
            <Image size={11} />
          </button>
          <button className="icon-btn" title="Add Sprite (drag to reorder z-order)" onClick={e => { e.stopPropagation(); addSlot(); }} data-testid="btn-add-slot">
            <Plus size={11} />
          </button>
        </div>
      </div>
      {spritesOpen && (
        <div className="section-content">
          <SpriteList
            state={state}
            dispatch={dispatch}
            imageInputRef={imageInputRef}
            setPendingSlotId={id => { pendingSlotId.current = id; }}
          />
        </div>
      )}

      <div className="panel-section-header" onClick={() => setAudioOpen(!audioOpen)}>
        {audioOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span>Audio</span>
        <div className="section-actions">
          <button className="icon-btn" title="Import audio" onClick={e => { e.stopPropagation(); audioInputRef.current?.click(); }} data-testid="btn-import-audio">
            <Plus size={11} />
          </button>
        </div>
      </div>
      {audioOpen && (
        <div className="section-content">
          {state.audioAssets.map(asset => (
            <div key={asset.id} className="hierarchy-item" style={{ paddingLeft: 8 }}>
              <span className="item-label">{asset.name}</span>
              <span className="item-hint">{asset.duration.toFixed(1)}s</span>
            </div>
          ))}
          {state.audioAssets.length === 0 && <div className="empty-hint">No audio. Import a track.</div>}
        </div>
      )}

      <div className="panel-section-header" onClick={() => setScenesOpen(!scenesOpen)}>
        {scenesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span>Scenes</span>
        <div className="section-actions">
          <button className="icon-btn" title="Add Scene" onClick={e => { e.stopPropagation(); dispatch({ type: "ADD_SCENE" }); }} data-testid="btn-add-scene">
            <Plus size={11} />
          </button>
        </div>
      </div>
      {scenesOpen && (
        <div className="section-content">
          {state.scenes.map(scene => (
            <div
              key={scene.id}
              className={`hierarchy-item${state.playMode === "scene" && scene.id === state.activeSceneId ? " selected" : ""}`}
              onClick={() => dispatch({ type: "SET_ACTIVE_SCENE", payload: scene.id })}
              style={{ paddingLeft: 8 }}
            >
              <span className="item-label">{scene.name}</span>
              <span className="item-hint">{scene.clips.length} clips</span>
            </div>
          ))}
          {state.activeSceneId && (
            <button
              className="small-btn"
              style={{ margin: "6px 8px" }}
              onClick={() => dispatch({ type: "ADD_SCENE_CLIP", payload: { sceneId: state.activeSceneId!, animationId: state.activeAnimationId } })}
              data-testid="btn-add-scene-clip"
            >
              Add current animation
            </button>
          )}
          {state.scenes.length === 0 && <div className="empty-hint">No scenes. Add one to stitch animations.</div>}
        </div>
      )}

      {/* Animations */}
      <div className="panel-section-header" onClick={() => setAnimsOpen(!animsOpen)}>
        {animsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span>Animations</span>
        <div className="section-actions">
          <button className="icon-btn" title="Add Animation" onClick={e => { e.stopPropagation(); dispatch({ type: "ADD_ANIMATION" }); }} data-testid="btn-add-anim">
            <Plus size={11} />
          </button>
        </div>
      </div>
      {animsOpen && (
        <div className="section-content">
          {state.entity.animations.map(a => (
            <div
              key={a.id}
              className={`hierarchy-item${a.id === state.activeAnimationId ? " selected" : ""}`}
              onClick={() => dispatch({ type: "SET_ACTIVE_ANIMATION", payload: a.id })}
              data-testid={`anim-item-${a.id}`}
              style={{ paddingLeft: "8px" }}
            >
              <span className="item-label">{a.name}</span>
              <span className="item-hint">{a.length}f @{a.fps}fps</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
