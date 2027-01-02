import { useRef, useEffect, useCallback } from "react";
import { ProjectState, WorldTransform, Bone, BoneTimelineKey } from "@/spriter/types";
import { Action } from "@/spriter/reducer";
import { drawScene } from "@/spriter/canvas";
import { computeWorldTransforms, degToRad, radToDeg } from "@/spriter/transforms";
import { getInterpolatedBones } from "@/spriter/interpolation";
import { solveIK2Bone } from "@/spriter/ik";

interface Props {
  state: ProjectState;
  dispatch: React.Dispatch<Action>;
}

interface DragState {
  active: boolean;
  type: "move" | "rotate" | "pan" | "camera" | "ik";
  boneId: string | null;
  ikParentId: string | null;
  // mouse start in screen space
  startX: number;
  startY: number;
  // world position of mouse at drag start
  startWorldX: number;
  startWorldY: number;
  // displayed bone transform at drag start (from interpolated state)
  startBoneX: number;
  startBoneY: number;
  startBoneRot: number;
  startBoneLen: number;
  startBoneScaleX: number;
  startBoneScaleY: number;
  startBoneAlpha: number;
  // pan start
  startPanX: number;
  startPanY: number;
  // camera start
  startCamX: number;
  startCamY: number;
  // whether this drag uses keyframe mode
  useKeyframe: boolean;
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

/** Camera moves only from its border or corner handles, so bones inside the frame stay selectable. */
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

/** Returns true if the active animation has ANY keyframe for this bone */
function boneHasTimeline(state: ProjectState, boneId: string): boolean {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  if (!anim) return false;
  return anim.boneTimelines.some(t => t.boneId === boneId && t.keys.length > 0);
}

/** Get the current interpolated transform for one bone */
function getDisplayedBone(state: ProjectState, boneId: string): Bone | undefined {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  if (!anim || anim.boneTimelines.length === 0) return state.entity.bones.find(b => b.id === boneId);
  const displayed = getInterpolatedBones(state.entity.bones, anim, state.currentFrame);
  return displayed.find(b => b.id === boneId);
}

export default function Viewport({ state, dispatch }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState>({
    active: false, type: "move", boneId: null, ikParentId: null,
    startX: 0, startY: 0, startWorldX: 0, startWorldY: 0,
    startBoneX: 0, startBoneY: 0, startBoneRot: 0,
    startBoneLen: 50, startBoneScaleX: 1, startBoneScaleY: 1, startBoneAlpha: 1,
    startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
    useKeyframe: false,
  });
  const spaceDown = useRef(false);

  /** Always returns the display (interpolated) bones for rendering */
  const getDisplayBones = useCallback(() => {
    const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
    if (!anim || anim.boneTimelines.length === 0) return state.entity.bones;
    return getInterpolatedBones(state.entity.bones, anim, state.currentFrame);
  }, [state]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const displayBones = getDisplayBones();
    const wts = computeWorldTransforms(displayBones);
    drawScene(ctx, canvas.width, canvas.height, state, wts);
  }, [state, getDisplayBones]);

  useEffect(() => { render(); }, [render]);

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

  /** Dispatch either ADD_KEYFRAME or UPDATE_BONE depending on autoKey mode */
  const dispatchBoneUpdate = useCallback((
    boneId: string,
    transform: Partial<{ x: number; y: number; rotation: number; scaleX: number; scaleY: number; alpha: number; length: number }>,
    currentFrame: number,
    displayedBone: Bone
  ) => {
    const hasTimeline = boneHasTimeline(state, boneId);
    const shouldKeyframe = state.autoKey || hasTimeline;

    if (shouldKeyframe) {
      const frame = Math.round(currentFrame);
      const fullTransform: BoneTimelineKey["transform"] = {
        x: displayedBone.x,
        y: displayedBone.y,
        rotation: displayedBone.rotation,
        scaleX: displayedBone.scaleX,
        scaleY: displayedBone.scaleY,
        alpha: displayedBone.alpha,
        length: displayedBone.length,
        ...transform,
      };
      dispatch({ type: "ADD_KEYFRAME", payload: { boneId, frame, transform: fullTransform } });
    } else {
      dispatch({ type: "UPDATE_BONE", payload: { id: boneId, ...transform } });
    }
  }, [state, dispatch]);

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();

    if (e.button === 1 || spaceDown.current) {
      drag.current = {
        ...drag.current, active: true, type: "pan",
        startX: e.clientX, startY: e.clientY,
        startPanX: state.panX, startPanY: state.panY,
        boneId: null, ikParentId: null, useKeyframe: false,
      };
      return;
    }
    if (e.button !== 0) return;

    const world = screenToWorld(e.clientX, e.clientY, canvas, state);

    if (state.tool === "add_bone") {
      const parentId = state.selectedBoneId || null;
      let localX = world.x, localY = world.y;
      if (parentId) {
        const displayBones = getDisplayBones();
        const wts = computeWorldTransforms(displayBones);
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

    // Bone hit test using display bones. Closest bone wins when shapes overlap.
    const displayBones = getDisplayBones();
    const wts = computeWorldTransforms(displayBones);
    let hitBone: string | null = null;
    let hitDistance = Infinity;
    for (const bone of displayBones) {
      const wt = wts[bone.id];
      if (!wt) continue;
      const distance = boneHitDistance(world.x, world.y, wt);
      if (distance !== null && distance < hitDistance) {
        hitDistance = distance;
        hitBone = bone.id;
      }
    }

    // Camera drag only from the frame border, and only when no bone was hit.
    if (!hitBone && state.camera.visible && (state.tool === "select" || state.tool === "pan")) {
      if (hitTestCameraHandle(world.x, world.y, state.camera, state.zoom)) {
        drag.current = {
          ...drag.current, active: true, type: "camera",
          startX: e.clientX, startY: e.clientY,
          startCamX: state.camera.x, startCamY: state.camera.y,
          startWorldX: world.x, startWorldY: world.y,
          boneId: null, ikParentId: null, useKeyframe: false,
        };
        return;
      }
    }

    if (hitBone) {
      dispatch({ type: "SELECT_BONE", payload: hitBone });
      const wt = wts[hitBone];
      // Use the DISPLAYED bone position as start (critical for keyframe fix)
      const displayedBone = displayBones.find(b => b.id === hitBone)!;
      if (!wt || !displayedBone) return;

      if (state.tool === "ik") {
        drag.current = {
          ...drag.current, active: true, type: "ik", boneId: hitBone,
          ikParentId: displayedBone.parentId,
          startX: e.clientX, startY: e.clientY,
          startWorldX: world.x, startWorldY: world.y,
          startBoneX: displayedBone.x, startBoneY: displayedBone.y,
          startBoneRot: displayedBone.rotation, startBoneLen: displayedBone.length,
          startBoneScaleX: displayedBone.scaleX, startBoneScaleY: displayedBone.scaleY,
          startBoneAlpha: displayedBone.alpha,
          startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
          useKeyframe: false,
        };
        return;
      }

      const rotHandleX = wt.x + Math.cos(degToRad(wt.rotation)) * (wt.length || 50);
      const rotHandleY = wt.y + Math.sin(degToRad(wt.rotation)) * (wt.length || 50);
      const isRotHandle = Math.hypot(world.x - rotHandleX, world.y - rotHandleY) < 15 / state.zoom;

      drag.current = {
        ...drag.current, active: true,
        type: (state.tool === "rotate" || isRotHandle) ? "rotate" : "move",
        boneId: hitBone,
        ikParentId: null,
        startX: e.clientX, startY: e.clientY,
        startWorldX: world.x, startWorldY: world.y,
        // Store from the DISPLAYED bone, not the base bone
        startBoneX: displayedBone.x, startBoneY: displayedBone.y,
        startBoneRot: displayedBone.rotation, startBoneLen: displayedBone.length,
        startBoneScaleX: displayedBone.scaleX, startBoneScaleY: displayedBone.scaleY,
        startBoneAlpha: displayedBone.alpha,
        startPanX: 0, startPanY: 0, startCamX: 0, startCamY: 0,
        useKeyframe: boneHasTimeline(state, hitBone) || state.autoKey,
      };
    } else {
      dispatch({ type: "SELECT_BONE", payload: null });
    }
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
      dispatch({ type: "UPDATE_CAMERA", payload: { x: d.startCamX + (world.x - d.startWorldX), y: d.startCamY + (world.y - d.startWorldY) } });
      return;
    }

    if (!d.boneId) return;

    const world = screenToWorld(e.clientX, e.clientY, canvas, state);

    if (d.type === "ik" && d.ikParentId) {
      const displayBones = getDisplayBones();
      const wts = computeWorldTransforms(displayBones);
      const parentDisplayBone = displayBones.find(b => b.id === d.ikParentId);
      const parentWt = d.ikParentId ? wts[d.ikParentId] : null;
      if (!parentDisplayBone || !parentWt) return;

      const endDisplayBone = displayBones.find(b => b.id === d.boneId);
      if (!endDisplayBone) return;

      const result = solveIK2Bone(parentWt.x, parentWt.y, parentDisplayBone.length || 50, endDisplayBone.length || 50, world.x, world.y);

      const grandParentWt = parentDisplayBone.parentId ? wts[parentDisplayBone.parentId] : null;
      const parentLocalRot = grandParentWt ? result.bone1Rotation - grandParentWt.rotation : result.bone1Rotation;

      // Use the same auto-key/keyframe logic for IK
      const parentDisplayed = displayBones.find(b => b.id === d.ikParentId)!;
      const endDisplayed = endDisplayBone;

      dispatchBoneUpdate(d.ikParentId, { rotation: parentLocalRot }, state.currentFrame, parentDisplayed);
      dispatchBoneUpdate(d.boneId, { rotation: result.bone2Rotation }, state.currentFrame, endDisplayed);
      return;
    }

    // For move/rotate, use display bones for parent transform
    const displayBones = getDisplayBones();
    const wts = computeWorldTransforms(displayBones);
    const displayedBone = displayBones.find(b => b.id === d.boneId);
    if (!displayedBone) return;

    if (d.type === "move") {
      const worldDx = world.x - d.startWorldX;
      const worldDy = world.y - d.startWorldY;

      // Convert world delta to parent-local delta using DISPLAY parent transform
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

      dispatchBoneUpdate(d.boneId, { x: nx, y: ny }, state.currentFrame, displayedBone);

    } else if (d.type === "rotate") {
      const wt = wts[d.boneId];
      if (!wt) return;
      const angleToStart = Math.atan2(d.startWorldY - wt.y, d.startWorldX - wt.x);
      const angleToCurrent = Math.atan2(world.y - wt.y, world.x - wt.x);
      let delta = radToDeg(angleToCurrent - angleToStart);
      if (state.snap) delta = Math.round(delta / 15) * 15;
      const newRot = d.startBoneRot + delta;

      dispatchBoneUpdate(d.boneId, { rotation: newRot }, state.currentFrame, displayedBone);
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
        data-testid="viewport-canvas"
      />
      <div className="viewport-overlay">
        <span className="zoom-badge">{Math.round(state.zoom * 100)}%</span>
        <span className="frame-badge">Frame {Math.round(state.currentFrame)}</span>
        {state.isPlaying && <span className="playing-badge">PLAYING</span>}
        {state.tool === "ik" && <span className="tool-badge">IK</span>}
        {state.autoKey && <span className="autokey-badge">AUTO-KEY</span>}
      </div>
    </div>
  );
}
