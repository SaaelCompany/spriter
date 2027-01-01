import { useCallback, useEffect, useRef, useState } from "react";
import {
  bonesInRect,
  computeWorldTransforms,
  getBoneLocal,
  hitTestBone,
  hitTestSprite,
  spritesInRect,
} from "../engine/bones";
import { findIkChain, solveTwoBoneIK } from "../engine/ik";
import { angleBetween, DEG, dist } from "../engine/math";
import { resolveCameraPose } from "../engine/camera";
import { readImageFiles } from "../engine/files";
import { drawScene, screenToWorld, type ViewCamera } from "../engine/render";
import {
  isItemSelected,
  makeSelection,
  primaryBoneId,
  selectionItems,
  toggleSelectionItem,
} from "../engine/selection";
import { usePlaybackPose, useStore } from "../store";
import type { SelectionItem } from "../types";

type DragState =
  | {
      kind: "pan";
      startX: number;
      startY: number;
      panX: number;
      panY: number;
    }
  | {
      kind: "moveBone";
      id: string;
      lastX: number;
      lastY: number;
    }
  | {
      kind: "rotateBone";
      id: string;
      originX: number;
      originY: number;
    }
  | {
      kind: "scaleBone";
      id: string;
      startDist: number;
      startScaleX: number;
      startScaleY: number;
      originX: number;
      originY: number;
    }
  | {
      kind: "addBone";
      parentId: string | null;
      startX: number;
      startY: number;
    }
  | {
      kind: "ik";
      tipId: string;
    }
  | {
      kind: "moveSelection";
      lastX: number;
      lastY: number;
      items: SelectionItem[];
    }
  | { kind: "moveCamera" }
  | {
      kind: "rotateCamera";
      startAngle: number;
      startRotation: number;
    }
  | {
      kind: "marquee";
      startWorldX: number;
      startWorldY: number;
      startScreenX: number;
      startScreenY: number;
      additive: boolean;
    };

export function Viewport() {
  const { state, dispatch } = useStore();
  const pose = usePlaybackPose();
  const anim = pose.animation;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [fileDrop, setFileDrop] = useState(false);
  const cam = useCallback((): ViewCamera => {
    const canvas = canvasRef.current!;
    return {
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    };
  }, [state.zoom, state.panX, state.panY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };

    const paint = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawScene(ctx, state.project, {
        time: pose.time,
        useAnimation: pose.useAnimation,
        showGrid: state.showGrid,
        showBones: state.showBones,
        showCamera: state.showCamera,
        cameraCrop: state.cameraCrop,
        onionSkin:
          state.onionSkin &&
          pose.useAnimation &&
          state.playMode === "animation",
        selection: state.selection,
        animation: pose.animation,
        cam: {
          zoom: state.zoom,
          panX: state.panX,
          panY: state.panY,
          width: canvas.clientWidth,
          height: canvas.clientHeight,
        },
      });
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    let raf = 0;
    const loop = () => {
      paint();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [state, pose]);

  const toWorld = (e: React.PointerEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scenePose = resolveCameraPose(
      state.project,
      pose.animation,
      pose.time,
      pose.useAnimation,
    );
    return screenToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      cam(),
      scenePose,
      state.cameraCrop,
    );
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const canvas = canvasRef.current!;
    canvas.setPointerCapture(e.pointerId);
    const world = toWorld(e);
    if (state.playMode === "composition") return;
    const layerLocked = (layerId: string) =>
      state.project.layers.find((l) => l.id === layerId)?.locked;
    const useAnim = pose.useAnimation;
    const worldMap = computeWorldTransforms(
      state.project.bones,
      anim,
      pose.time,
      useAnim,
    );
    const scenePose = resolveCameraPose(
      state.project,
      anim,
      pose.time,
      useAnim,
    );

    if (e.button === 1 || state.tool === "pan") {
      dragRef.current = {
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        panX: state.panX,
        panY: state.panY,
      };
      return;
    }

    if (state.tool === "addBone") {
      const parentId = primaryBoneId(state.selection);
      const parentWorld = parentId ? worldMap.get(parentId) : null;
      dragRef.current = {
        kind: "addBone",
        parentId,
        startX: parentWorld ? parentWorld.tipX : world.x,
        startY: parentWorld ? parentWorld.tipY : world.y,
      };
      return;
    }

    if (state.tool === "ik") {
      const tip =
        primaryBoneId(state.selection) ??
        hitTestBone(worldMap, state.project.bones, world.x, world.y, 14);
      if (tip && findIkChain(state.project.bones, tip)) {
        dispatch({ type: "SELECT", selection: { kind: "bone", id: tip } });
        dispatch({ type: "PUSH_HISTORY" });
        dragRef.current = { kind: "ik", tipId: tip };
      }
      return;
    }

    const visibleBones = state.project.bones.filter((b) => {
      const layer = state.project.layers.find((l) => l.id === b.layerId);
      return layer?.visible !== false && !layer?.locked;
    });
    const visibleSprites = state.project.sprites.filter((s) => {
      const layer = state.project.layers.find((l) => l.id === s.layerId);
      return layer?.visible !== false && !layer?.locked && s.visible;
    });
    const boneNear = state.showBones
      ? hitTestBone(worldMap, visibleBones, world.x, world.y, 6)
      : null;
    const spriteId = hitTestSprite(
      visibleSprites,
      worldMap,
      anim,
      pose.time,
      useAnim,
      world.x,
      world.y,
    );
    const boneId = state.showBones
      ? hitTestBone(worldMap, visibleBones, world.x, world.y, 12)
      : null;
    const hit: SelectionItem | null = boneNear
      ? { kind: "bone", id: boneNear }
      : spriteId
        ? { kind: "sprite", id: spriteId }
        : boneId
          ? { kind: "bone", id: boneId }
          : null;

    if (hit) {
      if (hit.kind === "bone") {
        const bone = state.project.bones.find((b) => b.id === hit.id);
        if (bone && layerLocked(bone.layerId)) return;
      }
      let nextSelection = state.selection;
      if (e.shiftKey) {
        nextSelection = toggleSelectionItem(state.selection, hit);
        dispatch({ type: "SELECT", selection: nextSelection });
      } else if (!isItemSelected(state.selection, hit.kind, hit.id)) {
        nextSelection = hit;
        dispatch({ type: "SELECT", selection: hit });
      }
      dispatch({ type: "PUSH_HISTORY" });
      if (hit.kind === "bone" && (state.tool === "rotate" || state.tool === "scale")) {
        const w = worldMap.get(hit.id)!;
        if (state.tool === "rotate") {
          dragRef.current = {
            kind: "rotateBone",
            id: hit.id,
            originX: w.worldX,
            originY: w.worldY,
          };
        } else {
          dragRef.current = {
            kind: "scaleBone",
            id: hit.id,
            startDist: Math.max(1, dist(world, { x: w.worldX, y: w.worldY })),
            startScaleX: w.scaleX,
            startScaleY: w.scaleY,
            originX: w.worldX,
            originY: w.worldY,
          };
        }
        return;
      }
      dragRef.current = {
        kind: "moveSelection",
        lastX: world.x,
        lastY: world.y,
        items: selectionItems(nextSelection),
      };
      return;
    }

    if (
      state.selection?.kind === "camera" ||
      (e.altKey && state.tool === "select")
    ) {
      dispatch({ type: "SELECT", selection: { kind: "camera" } });
      dispatch({ type: "PUSH_HISTORY" });
      if (state.tool === "rotate") {
        const rect = canvas.getBoundingClientRect();
        const cx = rect.left + rect.width / 2 + state.panX;
        const cy = rect.top + rect.height / 2 + state.panY;
        dragRef.current = {
          kind: "rotateCamera",
          startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
          startRotation: scenePose.rotation,
        };
      } else {
        dragRef.current = { kind: "moveCamera" };
      }
      return;
    }

    if (state.tool === "marquee" || state.tool === "select") {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      dragRef.current = {
        kind: "marquee",
        startWorldX: world.x,
        startWorldY: world.y,
        startScreenX: sx,
        startScreenY: sy,
        additive: e.shiftKey,
      };
      setMarqueeBox({ left: sx, top: sy, width: 0, height: 0 });
      return;
    }

    dispatch({ type: "SELECT", selection: null });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const world = toWorld(e);
    const useAnim = state.mode === "animate";

    if (drag.kind === "pan") {
      dispatch({
        type: "SET_VIEW",
        panX: drag.panX + (e.clientX - drag.startX),
        panY: drag.panY + (e.clientY - drag.startY),
      });
      return;
    }

    if (drag.kind === "marquee") {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      setMarqueeBox({
        left: Math.min(drag.startScreenX, sx),
        top: Math.min(drag.startScreenY, sy),
        width: Math.abs(sx - drag.startScreenX),
        height: Math.abs(sy - drag.startScreenY),
      });
      return;
    }

    if (drag.kind === "moveSelection") {
      const dx = world.x - drag.lastX;
      const dy = world.y - drag.lastY;
      drag.lastX = world.x;
      drag.lastY = world.y;
      if (dx || dy) {
        dispatch({
          type: "MOVE_SELECTION",
          dx,
          dy,
          items: drag.items,
          recordHistory: false,
        });
      }
      return;
    }

    if (drag.kind === "rotateBone") {
      const bone = state.project.bones.find((b) => b.id === drag.id);
      if (!bone) return;
      const worldMap = computeWorldTransforms(
        state.project.bones,
        anim,
        state.time,
        useAnim,
      );
      const w = worldMap.get(bone.id)!;
      const local = getBoneLocal(bone, anim, state.time, useAnim);
      const desiredWorld = angleBetween(
        { x: drag.originX, y: drag.originY },
        world,
      );
      const base = w.worldRotation - local.rotation;
      const nextRot = desiredWorld - base;
      if (state.mode === "setup") {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          rest: { rotation: nextRot },
          recordHistory: false,
        });
      } else {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          animate: { ...local, rotation: nextRot },
          recordHistory: false,
        });
      }
      return;
    }

    if (drag.kind === "scaleBone") {
      const bone = state.project.bones.find((b) => b.id === drag.id);
      if (!bone) return;
      const local = getBoneLocal(bone, anim, state.time, useAnim);
      const d = Math.max(1, dist(world, { x: drag.originX, y: drag.originY }));
      const factor = d / drag.startDist;
      const sx = drag.startScaleX * factor;
      const sy = drag.startScaleY * factor;
      if (state.mode === "setup") {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          rest: { scaleX: sx, scaleY: sy },
          recordHistory: false,
        });
      } else {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          animate: { ...local, scaleX: sx, scaleY: sy },
          recordHistory: false,
        });
      }
      return;
    }

    if (drag.kind === "ik") {
      const chain = findIkChain(state.project.bones, drag.tipId);
      if (!chain) return;
      const worldMap = computeWorldTransforms(
        state.project.bones,
        anim,
        state.time,
        useAnim,
      );
      const pw = worldMap.get(chain.parent.id)!;
      const cw = worldMap.get(chain.child.id)!;
      const parentLocal = getBoneLocal(chain.parent, anim, state.time, useAnim);
      const childLocal = getBoneLocal(chain.child, anim, state.time, useAnim);
      const solved = solveTwoBoneIK(
        chain.parent,
        chain.child,
        pw,
        cw,
        world,
        parentLocal,
        childLocal,
      );
      if (state.mode === "setup") {
        dispatch({
          type: "UPDATE_BONE",
          id: chain.parent.id,
          patch: {},
          rest: { rotation: solved.parent.rotation },
          recordHistory: false,
        });
        dispatch({
          type: "UPDATE_BONE",
          id: chain.child.id,
          patch: {},
          rest: { rotation: solved.child.rotation },
          recordHistory: false,
        });
      } else {
        dispatch({
          type: "UPDATE_BONE",
          id: chain.parent.id,
          patch: {},
          animate: { ...parentLocal, rotation: solved.parent.rotation },
          recordHistory: false,
        });
        dispatch({
          type: "UPDATE_BONE",
          id: chain.child.id,
          patch: {},
          animate: { ...childLocal, rotation: solved.child.rotation },
          recordHistory: false,
        });
      }
      return;
    }


    if (drag.kind === "moveCamera") {
      const scenePose = resolveCameraPose(
        state.project,
        anim,
        pose.time,
        useAnim,
      );
      const invZ = 1 / (Math.max(0.05, state.zoom) * Math.max(0.05, scenePose.zoom));
      let dx = e.movementX * invZ;
      let dy = e.movementY * invZ;
      if (state.cameraCrop) {
        const r = scenePose.rotation * DEG;
        const c = Math.cos(r);
        const s = Math.sin(r);
        const rx = dx * c - dy * s;
        const ry = dx * s + dy * c;
        dx = -rx;
        dy = -ry;
      }
      dispatch({
        type: "SET_CAMERA_POSE",
        pose: { x: scenePose.x + dx, y: scenePose.y + dy },
        recordHistory: false,
      });
      return;
    }

    if (drag.kind === "rotateCamera") {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2 + state.panX;
      const cy = rect.top + rect.height / 2 + state.panY;
      const ang =
        Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
      dispatch({
        type: "SET_CAMERA_POSE",
        pose: {
          rotation: drag.startRotation + (ang - drag.startAngle),
        },
        recordHistory: false,
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.kind === "addBone") {
      const world = toWorld(e);
      dispatch({
        type: "ADD_BONE",
        parentId: drag.parentId,
        x: drag.startX,
        y: drag.startY,
        tipX: world.x,
        tipY: world.y,
      });
      return;
    }
    if (drag.kind === "marquee") {
      const end = toWorld(e);
      setMarqueeBox(null);
      const useAnim = pose.useAnimation;
      const worldMap = computeWorldTransforms(
        state.project.bones,
        anim,
        pose.time,
        useAnim,
      );
      const visibleBones = state.project.bones.filter((b) => {
        const layer = state.project.layers.find((l) => l.id === b.layerId);
        return layer?.visible !== false && !layer?.locked;
      });
      const visibleSprites = state.project.sprites.filter((s) => {
        const layer = state.project.layers.find((l) => l.id === s.layerId);
        return layer?.visible !== false && !layer?.locked && s.visible;
      });
      const boneHits = bonesInRect(
        worldMap,
        visibleBones,
        drag.startWorldX,
        drag.startWorldY,
        end.x,
        end.y,
      );
      const spriteHits = spritesInRect(
        visibleSprites,
        worldMap,
        anim,
        pose.time,
        useAnim,
        drag.startWorldX,
        drag.startWorldY,
        end.x,
        end.y,
      );
      const hits: SelectionItem[] = [
        ...boneHits.map((id) => ({ kind: "bone" as const, id })),
        ...spriteHits.map((id) => ({ kind: "sprite" as const, id })),
      ];
      const tiny =
        Math.hypot(end.x - drag.startWorldX, end.y - drag.startWorldY) < 2;
      if (tiny && !hits.length) {
        if (!drag.additive) dispatch({ type: "SELECT", selection: null });
        return;
      }
      const next = makeSelection(
        drag.additive ? [...selectionItems(state.selection), ...hits] : hits,
      );
      dispatch({ type: "SELECT", selection: next });
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.shiftKey) {
      dispatch({
        type: "SET_VIEW",
        panX: state.panX - e.deltaX,
        panY: state.panY - e.deltaY,
      });
      return;
    }
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    dispatch({
      type: "SET_VIEW",
      zoom: Math.min(4, Math.max(0.2, state.zoom * factor)),
    });
  };

  const onFileDragOver = (e: React.DragEvent) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setFileDrop(true);
  };

  const onFileDrop = async (e: React.DragEvent) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    setFileDrop(false);
    const images = await readImageFiles([...e.dataTransfer.files]);
    if (!images.length) return;
    dispatch({ type: "ADD_IMAGES", images });
  };

  return (
    <div
      className={`viewport ${fileDrop ? "file-drop" : ""}`}
      onDragOver={onFileDragOver}
      onDragLeave={() => setFileDrop(false)}
      onDrop={(e) => void onFileDrop(e)}
    >
      <canvas
        ref={canvasRef}
        className={
          state.tool === "marquee"
            ? "cursor-crosshair"
            : state.tool === "select"
              ? "cursor-select"
              : undefined
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={(e) => {
          setMarqueeBox(null);
          onPointerUp(e);
        }}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
      {marqueeBox && (
        <div
          className="marquee-rect"
          style={{
            left: marqueeBox.left,
            top: marqueeBox.top,
            width: marqueeBox.width,
            height: marqueeBox.height,
          }}
        />
      )}
      <div className="viewport-hint">
        {state.playMode === "composition"
          ? `Мультик${pose.clipLabel ? ` · ${pose.clipLabel}` : ""}`
          : state.mode === "setup"
            ? "Режим скелета"
            : "Режим анимации"}{" "}
        · {toolLabel(state.tool)} · {Math.round(state.zoom * 100)}%
      </div>
    </div>
  );
}

function toolLabel(tool: string) {
  switch (tool) {
    case "select":
      return "Выделение";
    case "marquee":
      return "Рамка";
    case "rotate":
      return "Поворот";
    case "scale":
      return "Масштаб";
    case "addBone":
      return "Новая кость";
    case "pan":
      return "Панорама";
    case "ik":
      return "IK";
    default:
      return tool;
  }
}
