import { useRef } from "react";
import { ProjectState, Bone, SpriteSlot } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { importImage } from "@/spriter/fileio";
import { applyBoneEdit, getDisplayedBone } from "@/spriter/boneEdit";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
}

function NumInput({ label, value, onChange, step = 0.5, min, max }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number;
}) {
  return (
    <div className="prop-row">
      <label className="prop-label">{label}</label>
      <input
        type="number"
        className="prop-input"
        value={Math.round(value * 1000) / 1000}
        step={step}
        min={min}
        max={max}
        onChange={e => onChange(parseFloat(e.target.value) || 0)}
        data-testid={`prop-${label.toLowerCase().replace(/\s+/g, "-")}`}
      />
    </div>
  );
}

function BoneProps({ bone, state, dispatch }: { bone: Bone; state: ProjectState; dispatch: React.Dispatch<Action> }) {
  const upd = (partial: Partial<Bone>) => applyBoneEdit(state, dispatch, bone.id, partial);
  return (
    <div className="props-content">
      <div className="prop-group-title">Bone: {bone.name}</div>
      <div className="prop-row">
        <label className="prop-label">Name</label>
        <input type="text" className="prop-input" value={bone.name}
          onChange={e => dispatch({ type: "RENAME_BONE", payload: { id: bone.id, name: e.target.value } })} />
      </div>
      <div className="prop-group-title" style={{ marginTop: 8 }}>Transform</div>
      <NumInput label="X" value={bone.x} onChange={v => upd({ x: v })} />
      <NumInput label="Y" value={bone.y} onChange={v => upd({ y: v })} />
      <NumInput label="Rotation" value={bone.rotation} onChange={v => upd({ rotation: v })} step={1} />
      <NumInput label="Scale X" value={bone.scaleX} onChange={v => upd({ scaleX: v })} step={0.01} />
      <NumInput label="Scale Y" value={bone.scaleY} onChange={v => upd({ scaleY: v })} step={0.01} />
      <NumInput label="Length" value={bone.length} onChange={v => upd({ length: Math.max(1, v) })} step={1} min={1} />
      <div className="prop-row">
        <label className="prop-label">Alpha</label>
        <input type="range" min={0} max={1} step={0.01} value={bone.alpha}
          onChange={e => upd({ alpha: parseFloat(e.target.value) })} style={{ flex: 1 }} />
        <span className="prop-value">{bone.alpha.toFixed(2)}</span>
      </div>
      <div className="prop-row">
        <label className="prop-label">Color</label>
        <input type="color" value={bone.color} onChange={e => upd({ color: e.target.value })} className="color-input" />
      </div>
      <div className="prop-group-title" style={{ marginTop: 8 }}>Parent</div>
      <div className="prop-row">
        <label className="prop-label">Parent</label>
        <span className="prop-value-text">{bone.parentId || "none (root)"}</span>
      </div>
    </div>
  );
}

function SlotProps({ slot, state, dispatch }: { slot: SpriteSlot; state: ProjectState; dispatch: React.Dispatch<Action> }) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const upd = (partial: Partial<SpriteSlot>) => dispatch({ type: "UPDATE_SLOT", payload: { id: slot.id, ...partial } });

  const handleImageImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { upd({ image: await importImage(file) }); } catch { }
    e.target.value = "";
  };

  return (
    <div className="props-content">
      <div className="prop-group-title">Sprite: {slot.name}</div>
      <div className="prop-row">
        <label className="prop-label">Name</label>
        <input type="text" className="prop-input" value={slot.name} onChange={e => upd({ name: e.target.value })} />
      </div>

      <div className="prop-row">
        <label className="prop-label">Bone</label>
        <select
          className="prop-select"
          value={slot.boneId ?? ""}
          onChange={e => upd({ boneId: e.target.value === "" ? null : e.target.value })}
          data-testid="prop-slot-bone"
        >
          <option value="">— Free (no bone) —</option>
          {state.entity.bones.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <div className="prop-row">
        <label className="prop-label">Image</label>
        <div style={{ display: "flex", gap: 4, alignItems: "center", flex: 1 }}>
          {slot.image && <img src={slot.image} style={{ width: 24, height: 24, objectFit: "contain", border: "1px solid #333" }} alt="" />}
          <button className="small-btn" onClick={() => imageInputRef.current?.click()}>{slot.image ? "Change" : "Import..."}</button>
          {slot.image && <button className="small-btn" onClick={() => upd({ image: null })}>Clear</button>}
        </div>
      </div>
      <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageImport} style={{ display: "none" }} />

      <div className="prop-group-title" style={{ marginTop: 8 }}>Transform</div>
      <NumInput label="X" value={slot.x} onChange={v => upd({ x: v })} />
      <NumInput label="Y" value={slot.y} onChange={v => upd({ y: v })} />
      <NumInput label="Rotation" value={slot.rotation} onChange={v => upd({ rotation: v })} step={1} />
      <NumInput label="Scale X" value={slot.scaleX} onChange={v => upd({ scaleX: v })} step={0.01} />
      <NumInput label="Scale Y" value={slot.scaleY} onChange={v => upd({ scaleY: v })} step={0.01} />
      <div className="prop-row">
        <label className="prop-label">Alpha</label>
        <input type="range" min={0} max={1} step={0.01} value={slot.alpha}
          onChange={e => upd({ alpha: parseFloat(e.target.value) })} style={{ flex: 1 }} />
        <span className="prop-value">{slot.alpha.toFixed(2)}</span>
      </div>

      <div className="prop-group-title" style={{ marginTop: 8 }}>Pivot & Order</div>
      <NumInput label="Pivot X" value={slot.pivotX} onChange={v => upd({ pivotX: Math.max(0, Math.min(1, v)) })} step={0.05} min={0} max={1} />
      <NumInput label="Pivot Y" value={slot.pivotY} onChange={v => upd({ pivotY: Math.max(0, Math.min(1, v)) })} step={0.05} min={0} max={1} />
      <NumInput label="Z-Index" value={slot.zIndex} onChange={v => upd({ zIndex: Math.round(v) })} step={1} />
      <div className="prop-hint">Drag sprites in the hierarchy to reorder by z-index.</div>
    </div>
  );
}

function NoSelectionProps({ state, dispatch }: { state: ProjectState; dispatch: React.Dispatch<Action> }) {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  const bg = state.background;
  const cam = state.camera;
  const bgImageInputRef = useRef<HTMLInputElement>(null);

  const handleBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: "image", image: ev.target?.result as string } });
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="props-empty">
      <div className="prop-group-title">Background</div>
      <div className="prop-row">
        <label className="prop-label">Type</label>
        <select className="prop-select" value={bg.type}
          onChange={e => dispatch({ type: "UPDATE_BACKGROUND", payload: { type: e.target.value as typeof bg.type } })}>
          <option value="transparent">Transparent</option>
          <option value="color">Solid Color</option>
          <option value="gradient">Gradient</option>
          <option value="image">Image</option>
        </select>
      </div>
      {(bg.type === "color" || bg.type === "gradient") && (
        <div className="prop-row">
          <label className="prop-label">{bg.type === "gradient" ? "Color 1" : "Color"}</label>
          <input type="color" value={bg.color}
            onChange={e => dispatch({ type: "UPDATE_BACKGROUND", payload: { color: e.target.value } })}
            className="color-input" />
        </div>
      )}
      {bg.type === "gradient" && (
        <>
          <div className="prop-row">
            <label className="prop-label">Color 2</label>
            <input type="color" value={bg.color2}
              onChange={e => dispatch({ type: "UPDATE_BACKGROUND", payload: { color2: e.target.value } })}
              className="color-input" />
          </div>
          <div className="prop-row">
            <label className="prop-label">Angle</label>
            <input type="range" min={0} max={360} step={1} value={bg.gradientAngle}
              onChange={e => dispatch({ type: "UPDATE_BACKGROUND", payload: { gradientAngle: parseInt(e.target.value) } })}
              style={{ flex: 1 }} />
            <span className="prop-value">{bg.gradientAngle}°</span>
          </div>
        </>
      )}
      {bg.type === "image" && (
        <div className="prop-row">
          <label className="prop-label">Image</label>
          <div style={{ display: "flex", gap: 4, flex: 1 }}>
            <button className="small-btn" onClick={() => bgImageInputRef.current?.click()}>{bg.image ? "Change" : "Import..."}</button>
            {bg.image && <button className="small-btn" onClick={() => dispatch({ type: "UPDATE_BACKGROUND", payload: { image: null, type: "transparent" } })}>Clear</button>}
          </div>
        </div>
      )}
      <input ref={bgImageInputRef} type="file" accept="image/*" onChange={handleBgImage} style={{ display: "none" }} />

      <div className="prop-group-title" style={{ marginTop: 10 }}>Camera / Export Frame</div>
      <div className="prop-row">
        <label className="prop-label">Visible</label>
        <input type="checkbox" checked={cam.visible}
          onChange={e => dispatch({ type: "UPDATE_CAMERA", payload: { visible: e.target.checked } })} />
      </div>
      {([
        ["X", cam.x, (v: number) => dispatch({ type: "UPDATE_CAMERA", payload: { x: v } })],
        ["Y", cam.y, (v: number) => dispatch({ type: "UPDATE_CAMERA", payload: { y: v } })],
        ["Width", cam.width, (v: number) => dispatch({ type: "UPDATE_CAMERA", payload: { width: Math.max(1, v) } })],
        ["Height", cam.height, (v: number) => dispatch({ type: "UPDATE_CAMERA", payload: { height: Math.max(1, v) } })],
        ["Rotation", cam.rotation, (v: number) => dispatch({ type: "UPDATE_CAMERA", payload: { rotation: v } })],
      ] as [string, number, (v: number) => void][]).map(([label, val, onChange]) => (
        <div className="prop-row" key={label}>
          <label className="prop-label">{label}</label>
          <input type="number" className="prop-input" value={Math.round(val)} step={1}
            onChange={e => onChange(parseFloat(e.target.value) || 0)} />
        </div>
      ))}

      <div className="prop-group-title" style={{ marginTop: 10 }}>Onion Skin</div>
      <div className="prop-row">
        <label className="prop-label">Enabled</label>
        <input type="checkbox" checked={state.onionSkin?.enabled ?? false}
          onChange={() => dispatch({ type: "TOGGLE_ONION_SKIN" })} />
        <span className="prop-hint" style={{ marginLeft: 6 }}>Shortcut: O</span>
      </div>
      {state.onionSkin?.enabled && (
        <>
          <div className="prop-row">
            <label className="prop-label">Before</label>
            <input type="number" className="prop-input" min={0} max={8} step={1}
              value={state.onionSkin.before}
              onChange={e => dispatch({ type: "UPDATE_ONION_SKIN", payload: { before: Math.max(0, parseInt(e.target.value) || 0) } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">After</label>
            <input type="number" className="prop-input" min={0} max={8} step={1}
              value={state.onionSkin.after}
              onChange={e => dispatch({ type: "UPDATE_ONION_SKIN", payload: { after: Math.max(0, parseInt(e.target.value) || 0) } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">Step</label>
            <input type="number" className="prop-input" min={1} max={12} step={1}
              value={state.onionSkin.step}
              onChange={e => dispatch({ type: "UPDATE_ONION_SKIN", payload: { step: Math.max(1, parseInt(e.target.value) || 1) } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">Opacity</label>
            <input type="range" min={0.05} max={1} step={0.05} value={state.onionSkin.opacity}
              onChange={e => dispatch({ type: "UPDATE_ONION_SKIN", payload: { opacity: parseFloat(e.target.value) } })}
              style={{ flex: 1 }} />
            <span className="prop-value">{Math.round(state.onionSkin.opacity * 100)}%</span>
          </div>
          <div className="prop-hint">Blue = past frames · Orange = future frames</div>
        </>
      )}

      {anim && (
        <>
          <div className="prop-group-title" style={{ marginTop: 10 }}>Animation</div>
          <div className="prop-row">
            <label className="prop-label">Name</label>
            <input type="text" className="prop-input" value={anim.name}
              onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, name: e.target.value } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">Length</label>
            <input type="number" className="prop-input" value={anim.length} min={1} step={1}
              onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, length: Math.max(1, parseInt(e.target.value) || 1) } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">FPS</label>
            <input type="number" className="prop-input" value={anim.fps} min={1} max={120} step={1}
              onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, fps: Math.max(1, parseInt(e.target.value) || 12) } })} />
          </div>
          <div className="prop-row">
            <label className="prop-label">Loop</label>
            <input type="checkbox" checked={anim.loop}
              onChange={e => dispatch({ type: "UPDATE_ANIMATION", payload: { id: anim.id, loop: e.target.checked } })} />
          </div>
        </>
      )}
    </div>
  );
}

export default function PropertiesPanel({ state, dispatch }: Props) {
  const selectedBone = state.selectedBoneId ? getDisplayedBone(state, state.selectedBoneId) : undefined;
  const selectedSlot = state.entity.spriteSlots.find(s => s.id === state.selectedSlotId);

  return (
    <div className="panel props-panel" data-testid="properties-panel">
      {selectedBone ? (
        <BoneProps bone={selectedBone} state={state} dispatch={dispatch} />
      ) : selectedSlot ? (
        <SlotProps slot={selectedSlot} state={state} dispatch={dispatch} />
      ) : (
        <NoSelectionProps state={state} dispatch={dispatch} />
      )}
    </div>
  );
}
