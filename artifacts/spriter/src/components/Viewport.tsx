import { useRef, useEffect, useCallback, useState } from "react";
import { ProjectState, WorldTransform, Bone, SpriteSlot } from "@/spriter/types";
import { Action, spriteTransformOf } from "@/spriter/reducer";
import { drawScene, hitTestSprite, hitTestSpriteHandle, spritePivotLocal, spriteWorldOrigin } from "@/spriter/canvas";
import { importSpriteFiles } from "@/spriter/spriteImport";
import { computeWorldTransforms, degToRad, radToDeg } from "@/spriter/transforms";
import { solveIK2Bone } from "@/spriter/ik";
import { resolveView } from "@/spriter/resolve";
import { subscribeImages } from "@/spriter/imageCache";
import { applyBoneEdit, applySlotEdit, boneHasTimeline, slotHasTimeline } from "@/spriter/boneEdit";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
}

type DragType = "move" | "rotate" | "scale" | "pan" | "camera" | "ik" | "sprite-move" | "sprite-rotate" | "sprite-scale";

interface DragState {
  active: boolean;
  type: DragType;
  boneId: string | null;
  slotId: string | null;
  ikParentId: string | null;
  startX: number;
  startY: number;
  startWorldX: number;
  startWorldY: number;
  startBoneX: number;
  startBoneY: number;
  startBoneRot: number;
  startBoneLen: number;
  startBoneScaleX: number;
  startBoneScaleY: number;
  startBoneAlpha: number;
  startPanX: number;
  startPanY: number;
  startCamX: number;
  startCamY: number;
  startDist: number;
  startSlot: SpriteSlot | null;
  useKeyframe: boolean;
  scaleFromHandle: boolean;
  startHandleX: number;
  startHandleY: number;
}

function screenToWorld(sx: number, sy: number, canvas: HTMLCanvasElement, state: ProjectState) {
  const rect = canvas.getBoundingClientRect();
  const cx = (sx - rect.left - canvas.width / 2 - state.panX) / state.zoom;
  const cy = (sy - rect.top - canvas.height / 2 - state.panY) / state.zoom;
  return { x: cx, y: cy };
}

function boneHitDistance(wx: number, wy: number, wt: WorldTransform): number | null {
  const dx = wx - wt.x, dy = wy - wt.y;
  const rad = -degToRad(wt.rotation);
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  const length = wt.length || 50;
  const hw = Math.max(8, length * 0.18);
  if (lx < -hw || lx > length + hw) return null;
  const t = Math.abs(lx - length / 2) / (length / 2 + hw);
  if (Math.abs(ly) >= hw * (1 - t * 0.8)) return null;
  const clamped = Math.max(0, Math.min(length, lx));
  return Math.hypot(lx - clamped, ly);
}

function cameraLocal(wx: number, wy: number, cam: ProjectState["camera"]) {
  const dx = wx - cam.x, dy = wy - cam.y;
  const rad = -degToRad(cam.rotation);
  return {
    lx: dx * Math.cos(rad) - dy * Math.sin(rad),
    ly: dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

function hitTestCameraHandle(wx: number, wy: number, cam: ProjectState["camera"], zoom: number): boolean {
  const { lx, ly } = cameraLocal(wx, wy, cam);
  const hw = cam.width / 2;
  const hh = cam.height / 2;
  const pad = 8 / Math.max(zoom, 0.05);
  const nearCorner =
    (Math.abs(Math.abs(lx) - hw) <= pad * 1.6 && Math.abs(Math.abs(ly) - hh) <= pad * 1.6);
  if (nearCorner) return true;
  const insideOuter = lx >= -hw - pad && lx <= hw + pad && ly >= -hh - pad && ly <= hh + pad;
  const outsideInner = lx < -hw + pad || lx > hw - pad || ly < -hh + pad || ly > hh - pad;
  return insideOuter && outsideInner;
}

export default function Viewport({ state, dispatch }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [imageTick, setImageTick] = useState(0);
  const drag = useRef<DragState>({
    active: false, type: "move", boneId: null, slotId: null, ikParentId: null,
    startX: 0, startY: 0, startWorldX: 0, startWorldY: 0,
    startBoneX: 0, startBoneY: 0, startBoneRot: 0,
    startBoneLen: 50, startBoneScaleX: 1, startBoneScaleY: 1, startBoneAlpha: 1,
    startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0, startDist: 1,
    startSlot: null, useKeyframe: false,
    scaleFromHandle: false, startHandleX: 0, startHandleY: 0,
  });
  const spaceDown = useRef(false);

  const getView = useCallback(() => resolveView(state), [state]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const view = getView();
    const wts = computeWorldTransforms(view.bones);
    drawScene(ctx, canvas.width, canvas.height, state, wts, {
      overlay: true,
      bones: view.bones,
      slots: view.slots,
      camera: view.camera,
      frame: view.frame,
      mouth: view.mouth,
    });
  }, [state, getView, imageTick]);

  useEffect(() => { render(); }, [render]);
  useEffect(() => subscribeImages(() => setImageTick(tick => tick + 1)), []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ro = new ResizeObserver(() => {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      render();
    });
    ro.observe(container);
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    return () => ro.disconnect();
  }, [render]);

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();

    if (e.button === 1 || spaceDown.current) {
      drag.current = {
        ...drag.current, active: true, type: "pan",
        startX: e.clientX, startY: e.clientY,
        startPanX: state.panX, startPanY: state.panY,
        boneId: null, slotId: null, ikParentId: null, useKeyframe: false, startSlot: null,
      };
      return;
    }
    if (e.button !== 0) return;

    const world = screenToWorld(e.clientX, e.clientY, canvas, state);
    const view = getView();
    const wts = computeWorldTransforms(view.bones);

    if (state.tool === "add_bone") {
      const parentId = state.selectedBoneId || null;
      let localX = world.x, localY = world.y;
      if (parentId) {
        const parentWt = wts[parentId];
        if (parentWt) {
          const dx = world.x - parentWt.x, dy = world.y - parentWt.y;
          const rad = -degToRad(parentWt.rotation);
          localX = (dx * Math.cos(rad) - dy * Math.sin(rad)) / (parentWt.scaleX || 1);
          localY = (dx * Math.sin(rad) + dy * Math.cos(rad)) / (parentWt.scaleY || 1);
        }
      }
      dispatch({ type: "ADD_BONE", payload: { parentId, x: Math.round(localX), y: Math.round(localY) } });
      dispatch({ type: "SET_TOOL", payload: "select" });
      return;
    }

    const identityWt: WorldTransform = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 };
    const selectedSlot = state.selectedSlotId ? view.slots.find(slot => slot.id === state.selectedSlotId) : null;
    if (selectedSlot && (state.tool === "select" || state.tool === "scale")) {
      const selectedBone = selectedSlot.boneId ? wts[selectedSlot.boneId] : identityWt;
      const handle = selectedBone ? hitTestSpriteHandle(world.x, world.y, selectedSlot, selectedBone, state.zoom) : null;
      if (handle && selectedBone) {
        const origin = spriteWorldOrigin(selectedSlot, selectedBone);
        drag.current = {
          ...drag.current, active: true, type: "sprite-scale", boneId: null, slotId: selectedSlot.id, ikParentId: null,
          startX: e.clientX, startY: e.clientY,
          startWorldX: world.x, startWorldY: world.y,
          startBoneX: selectedSlot.x, startBoneY: selectedSlot.y,
          startBoneRot: selectedSlot.rotation, startBoneLen: 0,
          startBoneScaleX: selectedSlot.scaleX, startBoneScaleY: selectedSlot.scaleY,
          startBoneAlpha: selectedSlot.alpha,
          startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
          startDist: Math.max(8, Math.hypot(world.x - origin.x, world.y - origin.y)),
          startSlot: selectedSlot,
          useKeyframe: slotHasTimeline(state, selectedSlot.id) || state.autoKey,
          scaleFromHandle: true, startHandleX: handle.x, startHandleY: handle.y,
        };
        return;
      }
    }

    let hitSlot: SpriteSlot | null = null;
    const sorted = [...view.slots].sort((a, b) => b.zIndex - a.zIndex);
    for (const slot of sorted) {
      const boneWt = slot.boneId ? wts[slot.boneId] : identityWt;
      if (!boneWt) continue;
      if (hitTestSprite(world.x, world.y, slot, boneWt)) {
        hitSlot = slot;
        break;
      }
    }

    let hitBone: string | null = null;
    let hitDistance = Infinity;
    if (!hitSlot && state.showBones) {
      for (const bone of view.bones) {
        const wt = wts[bone.id];
        if (!wt) continue;
        const distance = boneHitDistance(world.x, world.y, wt);
        if (distance !== null && distance < hitDistance) {
          hitDistance = distance;
          hitBone = bone.id;
        }
      }
    }

    if (!hitBone && !hitSlot && view.camera.visible && (state.tool === "select" || state.tool === "pan" || state.tool === "scale" || state.tool === "rotate")) {
      if (hitTestCameraHandle(world.x, world.y, view.camera, state.zoom)) {
        dispatch({ type: "SELECT_CAMERA", payload: true });
        drag.current = {
          ...drag.current, active: true, type: "camera",
          startX: e.clientX, startY: e.clientY,
          startCamX: view.camera.x, startCamY: view.camera.y,
          startWorldX: world.x, startWorldY: world.y,
          boneId: null, slotId: null, ikParentId: null, useKeyframe: false, startSlot: null,
        };
        return;
      }
    }

    if (hitBone) {
      dispatch({ type: "SELECT_BONE", payload: hitBone });
      const wt = wts[hitBone];
      const displayedBone = view.bones.find(b => b.id === hitBone)!;
      if (!wt || !displayedBone) return;

      if (state.tool === "ik") {
        drag.current = {
          ...drag.current, active: true, type: "ik", boneId: hitBone, slotId: null,
          ikParentId: displayedBone.parentId,
          startX: e.clientX, startY: e.clientY,
          startWorldX: world.x, startWorldY: world.y,
          startBoneX: displayedBone.x, startBoneY: displayedBone.y,
          startBoneRot: displayedBone.rotation, startBoneLen: displayedBone.length,
          startBoneScaleX: displayedBone.scaleX, startBoneScaleY: displayedBone.scaleY,
          startBoneAlpha: displayedBone.alpha,
          startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0, startDist: 1,
          startSlot: null, useKeyframe: false,
        };
        return;
      }

      const rotHandleX = wt.x + Math.cos(degToRad(wt.rotation)) * (wt.length || 50);
      const rotHandleY = wt.y + Math.sin(degToRad(wt.rotation)) * (wt.length || 50);
      const isRotHandle = Math.hypot(world.x - rotHandleX, world.y - rotHandleY) < 15 / state.zoom;
      const type: DragType = state.tool === "scale" ? "scale" : (state.tool === "rotate" || isRotHandle) ? "rotate" : "move";

      drag.current = {
        ...drag.current, active: true, type, boneId: hitBone, slotId: null, ikParentId: null,
        startX: e.clientX, startY: e.clientY,
        startWorldX: world.x, startWorldY: world.y,
        startBoneX: displayedBone.x, startBoneY: displayedBone.y,
        startBoneRot: displayedBone.rotation, startBoneLen: displayedBone.length,
        startBoneScaleX: displayedBone.scaleX, startBoneScaleY: displayedBone.scaleY,
        startBoneAlpha: displayedBone.alpha,
        startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
        startDist: Math.max(8, Math.hypot(world.x - wt.x, world.y - wt.y)),
        startSlot: null,
        useKeyframe: boneHasTimeline(state, hitBone) || state.autoKey,
      };
      return;
    }

    if (hitSlot) {
      dispatch({ type: "SELECT_SLOT", payload: hitSlot.id });
      const boneWt = hitSlot.boneId ? wts[hitSlot.boneId] : identityWt;
      const origin = boneWt ? spriteWorldOrigin(hitSlot, boneWt) : { x: world.x, y: world.y };
      const type: DragType = state.tool === "scale" ? "sprite-scale" : state.tool === "rotate" ? "sprite-rotate" : "sprite-move";
      drag.current = {
        ...drag.current, active: true, type, boneId: null, slotId: hitSlot.id, ikParentId: null,
        startX: e.clientX, startY: e.clientY,
        startWorldX: world.x, startWorldY: world.y,
        startBoneX: hitSlot.x, startBoneY: hitSlot.y,
        startBoneRot: hitSlot.rotation, startBoneLen: 0,
        startBoneScaleX: hitSlot.scaleX, startBoneScaleY: hitSlot.scaleY,
        startBoneAlpha: hitSlot.alpha,
        startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
        startDist: Math.max(8, Math.hypot(world.x - origin.x, world.y - origin.y)),
        startSlot: hitSlot,
        useKeyframe: slotHasTimeline(state, hitSlot.id) || state.autoKey,
        scaleFromHandle: false, startHandleX: 0, startHandleY: 0,
      };
      return;
    }

    dispatch({ type: "SELECT_BONE", payload: null });
  };

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !drag.current.active) return;
    const d = drag.current;

    if (d.type === "pan") {
      dispatch({ type: "UPDATE_VIEWPORT", payload: { panX: d.startPanX + e.clientX - d.startX, panY: d.startPanY + e.clientY - d.startY } });
      return;
    }

    if (d.type === "camera") {
      const world = screenToWorld(e.clientX, e.clientY, canvas, state);
      const view = getView();
      dispatch({
        type: "UPDATE_CAMERA",
        payload: {
          x: d.startCamX + (world.x - d.startWorldX),
          y: d.startCamY + (world.y - d.startWorldY),
          width: view.camera.width,
          height: view.camera.height,
          rotation: view.camera.rotation,
        },
      });
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY, canvas, state);
    const view = getView();
    const wts = computeWorldTransforms(view.bones);

    if (d.slotId && d.startSlot) {
      const slot = d.startSlot;
      const identityWt: WorldTransform = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 };
      const boneWt = slot.boneId ? wts[slot.boneId] : identityWt;
      if (!boneWt) return;

      if (d.type === "sprite-move") {
        const worldDx = world.x - d.startWorldX;
        const worldDy = world.y - d.startWorldY;
        const rad = -degToRad(boneWt.rotation + slot.rotation);
        const sx = (boneWt.scaleX * slot.scaleX) || 1;
        const sy = (boneWt.scaleY * slot.scaleY) || 1;
        let nx = d.startBoneX + (worldDx * Math.cos(rad) - worldDy * Math.sin(rad)) / sx;
        let ny = d.startBoneY + (worldDx * Math.sin(rad) + worldDy * Math.cos(rad)) / sy;
        if (state.snap) { nx = Math.round(nx); ny = Math.round(ny); }
        applySlotEdit(state, dispatch, d.slotId, { x: nx, y: ny });
      } else if (d.type === "sprite-rotate") {
        const origin = spriteWorldOrigin(slot, boneWt);
        const angleToStart = Math.atan2(d.startWorldY - origin.y, d.startWorldX - origin.x);
        const angleToCurrent = Math.atan2(world.y - origin.y, world.x - origin.x);
        let delta = radToDeg(angleToCurrent - angleToStart);
        if (state.snap) delta = Math.round(delta / 15) * 15;
        applySlotEdit(state, dispatch, d.slotId, { rotation: d.startBoneRot + delta });
      } else if (d.type === "sprite-scale") {
        if (d.scaleFromHandle && d.startSlot) {
          const local = spritePivotLocal(world.x, world.y, d.startSlot, boneWt);
          const scaleX = Math.abs(d.startHandleX) < 0.001 ? d.startBoneScaleX : d.startBoneScaleX * (local.x / d.startHandleX);
          const scaleY = Math.abs(d.startHandleY) < 0.001 ? d.startBoneScaleY : d.startBoneScaleY * (local.y / d.startHandleY);
          applySlotEdit(state, dispatch, d.slotId, {
            scaleX: Math.max(0.05, Math.abs(scaleX)),
            scaleY: Math.max(0.05, Math.abs(scaleY)),
          });
        } else {
          const origin = spriteWorldOrigin(slot, boneWt);
          const dist = Math.max(8, Math.hypot(world.x - origin.x, world.y - origin.y));
          const factor = dist / d.startDist;
          applySlotEdit(state, dispatch, d.slotId, {
            scaleX: Math.max(0.05, d.startBoneScaleX * factor),
            scaleY: Math.max(0.05, d.startBoneScaleY * factor),
          });
        }
      }
      return;
    }

    if (!d.boneId) return;
    const displayedBone = view.bones.find(b => b.id === d.boneId);
    if (!displayedBone) return;

    if (d.type === "ik" && d.ikParentId) {
      const parentDisplayBone = view.bones.find(b => b.id === d.ikParentId);
      const parentWt = wts[d.ikParentId];
      if (!parentDisplayBone || !parentWt) return;
      const endDisplayBone = displayedBone;
      const result = solveIK2Bone(parentWt.x, parentWt.y, parentDisplayBone.length || 50, endDisplayBone.length || 50, world.x, world.y);
      const grandParentWt = parentDisplayBone.parentId ? wts[parentDisplayBone.parentId] : null;
      const parentLocalRot = grandParentWt ? result.bone1Rotation - grandParentWt.rotation : result.bone1Rotation;
      applyBoneEdit(state, dispatch, d.ikParentId, { rotation: parentLocalRot });
      applyBoneEdit(state, dispatch, d.boneId, { rotation: result.bone2Rotation });
      return;
    }

    if (d.type === "move") {
      const worldDx = world.x - d.startWorldX;
      const worldDy = world.y - d.startWorldY;
      let ldx = worldDx, ldy = worldDy;
      if (displayedBone.parentId) {
        const parentWt = wts[displayedBone.parentId];
        if (parentWt) {
          const rad = -degToRad(parentWt.rotation);
          ldx = (worldDx * Math.cos(rad) - worldDy * Math.sin(rad)) / (parentWt.scaleX || 1);
          ldy = (worldDx * Math.sin(rad) + worldDy * Math.cos(rad)) / (parentWt.scaleY || 1);
        }
      }
      let nx = d.startBoneX + ldx;
      let ny = d.startBoneY + ldy;
      if (state.snap) { nx = Math.round(nx); ny = Math.round(ny); }
      applyBoneEdit(state, dispatch, d.boneId, { x: nx, y: ny });
    } else if (d.type === "rotate") {
      const wt = wts[d.boneId];
      if (!wt) return;
      const angleToStart = Math.atan2(d.startWorldY - wt.y, d.startWorldX - wt.x);
      const angleToCurrent = Math.atan2(world.y - wt.y, world.x - wt.x);
      let delta = radToDeg(angleToCurrent - angleToStart);
      if (state.snap) delta = Math.round(delta / 15) * 15;
      applyBoneEdit(state, dispatch, d.boneId, { rotation: d.startBoneRot + delta });
    } else if (d.type === "scale") {
      const wt = wts[d.boneId];
      if (!wt) return;
      const dist = Math.max(8, Math.hypot(world.x - wt.x, world.y - wt.y));
      const factor = dist / d.startDist;
      applyBoneEdit(state, dispatch, d.boneId, {
        scaleX: Math.max(0.05, d.startBoneScaleX * factor),
        scaleY: Math.max(0.05, d.startBoneScaleY * factor),
      });
    }
  };

  const onMouseUp = () => { drag.current.active = false; };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    dispatch({ type: "UPDATE_VIEWPORT", payload: { zoom: Math.max(0.05, Math.min(10, state.zoom * factor)) } });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return;
      if (e.code === "Space") { spaceDown.current = true; e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.code === "Space") spaceDown.current = false; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); };
  }, []);

  const cursor =
    state.tool === "pan" || spaceDown.current ? "grab"
    : state.tool === "rotate" ? "crosshair"
    : state.tool === "scale" ? "nwse-resize"
    : state.tool === "add_bone" ? "cell"
    : state.tool === "ik" ? "crosshair"
    : "default";

  return (
    <div ref={containerRef} className="viewport" data-testid="viewport" style={{ position: "relative" }}>
      <canvas
        ref={canvasRef}
        style={{ display: "block", cursor }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        onWheel={onWheel}
        onContextMenu={e => e.preventDefault()}
        onDragOver={e => {
          if ([...e.dataTransfer.types].includes("Files")) e.preventDefault();
        }}
        onDrop={e => {
          const files = [...e.dataTransfer.files];
          if (files.length === 0) return;
          e.preventDefault();
          const canvas = canvasRef.current;
          if (!canvas) return;
          const world = screenToWorld(e.clientX, e.clientY, canvas, state);
          void importSpriteFiles(files, state, dispatch, { boneId: null, origin: world });
        }}
        data-testid="viewport-canvas"
      />
      <div className="viewport-overlay">
        <span className="zoom-badge">{Math.round(state.zoom * 100)}%</span>
        <span className="frame-badge">Frame {Math.round(state.currentFrame)}</span>
        {state.isPlaying && <span className="playing-badge">PLAYING</span>}
        {state.tool === "ik" && <span className="tool-badge">IK</span>}
        {state.tool === "scale" && <span className="tool-badge">SCALE</span>}
        {state.selectedSlotId && <span className="tool-badge">DRAG CORNER TO RESIZE</span>}
        {state.autoKey && <span className="autokey-badge">AUTO-KEY</span>}
        {!state.showBones && <span className="tool-badge">BONES HIDDEN</span>}
      </div>
    </div>
  );
}
