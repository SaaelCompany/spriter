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
import { usePlaybackPose, useStore } from "../store";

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
      kind: "moveSprite";
      id: string;
      lastX: number;
      lastY: number;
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
        selectionId:
          state.selection && state.selection.kind !== "camera"
            ? state.selection.id
            : null,
        selectionKind: state.selection?.kind ?? null,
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

    if (e.button === 1 || state.tool === "pan" || e.shiftKey) {
      dragRef.current = {
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        panX: state.panX,
        panY: state.panY,
      };
      return;
    }

    if (state.tool === "marquee") {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      dragRef.current = {
        kind: "marquee",
        startWorldX: world.x,
        startWorldY: world.y,
        startScreenX: sx,
        startScreenY: sy,
      };
      setMarqueeBox({ left: sx, top: sy, width: 0, height: 0 });
      return;
    }

    if (
      state.selection?.kind === "camera" ||
      (e.altKey && state.tool === "select")
    ) {
      dispatch({ type: "SELECT", selection: { kind: "camera" } });
      dispatch({ type: "PUSH_HISTORY" });
      if (state.tool === "rotate") {
        const canvas = canvasRef.current!;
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

    if (state.tool === "addBone") {
      const parentId =
        state.selection?.kind === "bone" ? state.selection.id : null;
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
        state.selection?.kind === "bone"
          ? state.selection.id
          : hitTestBone(worldMap, state.project.bones, world.x, world.y, 14);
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
    const boneId = hitTestBone(worldMap, visibleBones, world.x, world.y, 12);
    const spriteId = hitTestSprite(
      visibleSprites,
      worldMap,
      anim,
      pose.time,
      useAnim,
      world.x,
      world.y,
    );

    if (boneId) {
      const bone = state.project.bones.find((b) => b.id === boneId);
      if (bone && layerLocked(bone.layerId)) return;
      dispatch({ type: "SELECT", selection: { kind: "bone", id: boneId } });
      dispatch({ type: "PUSH_HISTORY" });
      const w = worldMap.get(boneId)!;
      if (state.tool === "rotate") {
        dragRef.current = {
          kind: "rotateBone",
          id: boneId,
          originX: w.worldX,
          originY: w.worldY,
        };
      } else if (state.tool === "scale") {
        dragRef.current = {
          kind: "scaleBone",
          id: boneId,
          startDist: Math.max(1, dist(world, { x: w.worldX, y: w.worldY })),
          startScaleX: w.scaleX,
          startScaleY: w.scaleY,
          originX: w.worldX,
          originY: w.worldY,
        };
      } else {
        dragRef.current = {
          kind: "moveBone",
          id: boneId,
          lastX: world.x,
          lastY: world.y,
        };
      }
      return;
    }

    if (spriteId) {
      dispatch({ type: "SELECT", selection: { kind: "sprite", id: spriteId } });
      dispatch({ type: "PUSH_HISTORY" });
      dragRef.current = {
        kind: "moveSprite",
        id: spriteId,
        lastX: world.x,
        lastY: world.y,
      };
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

    if (drag.kind === "moveBone") {
      const bone = state.project.bones.find((b) => b.id === drag.id);
      if (!bone) return;
      const local = getBoneLocal(bone, anim, state.time, useAnim);
      const dx = world.x - drag.lastX;
      const dy = world.y - drag.lastY;
      drag.lastX = world.x;
      drag.lastY = world.y;
      if (state.mode === "setup") {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          rest: { x: local.x + dx, y: local.y + dy },
          recordHistory: false,
        });
      } else {
        dispatch({
          type: "UPDATE_BONE",
          id: bone.id,
          patch: {},
          animate: { x: local.x + dx, y: local.y + dy },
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

    if (drag.kind === "moveSprite") {
      const sprite = state.project.sprites.find((s) => s.id === drag.id);
      if (!sprite) return;
      const dx = world.x - drag.lastX;
      const dy = world.y - drag.lastY;
      drag.lastX = world.x;
      drag.lastY = world.y;
      dispatch({
        type: "UPDATE_SPRITE",
        id: sprite.id,
        patch: {},
        local: { x: sprite.local.x + dx, y: sprite.local.y + dy },
        recordHistory: false,
      });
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
      if (boneHits.length) {
        dispatch({
          type: "SELECT",
          selection: { kind: "bone", id: boneHits[0] },
        });
        return;
      }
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
      if (spriteHits.length) {
        dispatch({
          type: "SELECT",
          selection: { kind: "sprite", id: spriteHits[0] },
        });
        return;
      }
      dispatch({ type: "SELECT", selection: null });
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
