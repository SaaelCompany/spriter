import type {
  Animation,
  Bone,
  ImageAsset,
  Project,
  WorldTransform,
} from "../types";
import { computeWorldTransforms, getSpriteWorld } from "./bones";

export type ViewCamera = {
  zoom: number;
  panX: number;
  panY: number;
  width: number;
  height: number;
};

const imageCache = new Map<string, HTMLImageElement>();

export function getImage(asset: ImageAsset): HTMLImageElement | null {
  const cached = imageCache.get(asset.id);
  if (cached) return cached;
  const img = new Image();
  img.src = asset.dataUrl;
  imageCache.set(asset.id, img);
  return img;
}

export function screenToWorld(
  sx: number,
  sy: number,
  cam: ViewCamera,
): { x: number; y: number } {
  return {
    x: (sx - cam.width / 2 - cam.panX) / cam.zoom,
    y: (sy - cam.height / 2 - cam.panY) / cam.zoom,
  };
}

export function worldToScreen(
  x: number,
  y: number,
  cam: ViewCamera,
): { x: number; y: number } {
  return {
    x: x * cam.zoom + cam.width / 2 + cam.panX,
    y: y * cam.zoom + cam.height / 2 + cam.panY,
  };
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  project: Project,
  opts: {
    time: number;
    useAnimation: boolean;
    showGrid: boolean;
    showBones: boolean;
    showCamera: boolean;
    onionSkin: boolean;
    selectionId: string | null;
    selectionKind: "bone" | "sprite" | null;
    cam: ViewCamera;
    animation?: Animation | null;
    ghostAlpha?: number;
  },
) {
  const { cam } = opts;
  ctx.save();
  ctx.clearRect(0, 0, cam.width, cam.height);

  // Atmosphere background
  const grad = ctx.createLinearGradient(0, 0, 0, cam.height);
  grad.addColorStop(0, "#1a2420");
  grad.addColorStop(0.55, "#24302a");
  grad.addColorStop(1, "#1c2622");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cam.width, cam.height);

  ctx.translate(cam.width / 2 + cam.panX, cam.height / 2 + cam.panY);
  ctx.scale(cam.zoom, cam.zoom);

  if (opts.showGrid) drawGrid(ctx, cam);
  if (opts.showCamera) drawCameraFrame(ctx, project.camera.width, project.camera.height);

  const anim =
    opts.animation ??
    project.animations.find((a) => a.id === project.activeAnimationId) ??
    null;

  if (opts.onionSkin && opts.useAnimation && anim) {
    const step = anim.duration / 8;
    drawOnion(ctx, project, anim, opts.time - step, 0.12);
    drawOnion(ctx, project, anim, opts.time + step, 0.12);
  }

  const world = computeWorldTransforms(
    project.bones,
    anim,
    opts.time,
    opts.useAnimation,
  );

  const layers = [...project.layers].sort((a, b) => a.order - b.order);
  for (const layer of layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    const layerSprites = project.sprites.filter((s) => s.layerId === layer.id);
    drawSprites(
      ctx,
      project,
      layerSprites,
      world,
      anim,
      opts.time,
      opts.useAnimation,
      opts.selectionId,
      opts.selectionKind,
    );
    if (opts.showBones) {
      const layerBones = project.bones.filter((b) => b.layerId === layer.id);
      drawBones(
        ctx,
        layerBones,
        world,
        opts.selectionId,
        opts.selectionKind,
      );
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawOnion(
  ctx: CanvasRenderingContext2D,
  project: Project,
  anim: Animation,
  time: number,
  alpha: number,
) {
  const t = ((time % anim.duration) + anim.duration) % anim.duration;
  const world = computeWorldTransforms(project.bones, anim, t, true);
  ctx.save();
  ctx.globalAlpha = alpha;
  drawSprites(ctx, project, project.sprites, world, anim, t, true, null, null);
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, cam: ViewCamera) {
  const size = 50;
  const extent = Math.max(cam.width, cam.height) / cam.zoom + 400;
  ctx.save();
  ctx.strokeStyle = "rgba(180, 210, 190, 0.08)";
  ctx.lineWidth = 1 / cam.zoom;
  ctx.beginPath();
  for (let x = -extent; x <= extent; x += size) {
    ctx.moveTo(x, -extent);
    ctx.lineTo(x, extent);
  }
  for (let y = -extent; y <= extent; y += size) {
    ctx.moveTo(-extent, y);
    ctx.lineTo(extent, y);
  }
  ctx.stroke();
  // axes
  ctx.strokeStyle = "rgba(232, 149, 90, 0.35)";
  ctx.beginPath();
  ctx.moveTo(-extent, 0);
  ctx.lineTo(extent, 0);
  ctx.moveTo(0, -extent);
  ctx.lineTo(0, extent);
  ctx.stroke();
  ctx.restore();
}

function drawCameraFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.strokeStyle = "rgba(255, 214, 170, 0.55)";
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255, 214, 170, 0.08)";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawSprites(
  ctx: CanvasRenderingContext2D,
  project: Project,
  sprites: Project["sprites"],
  world: Map<string, WorldTransform>,
  anim: Animation | null,
  time: number,
  useAnimation: boolean,
  selectionId: string | null,
  selectionKind: "bone" | "sprite" | null,
) {
  const sorted = [...sprites].sort((a, b) => a.zIndex - b.zIndex);
  for (const sprite of sorted) {
    const w = getSpriteWorld(sprite, world, anim, time, useAnimation);
    if (!w.visible) continue;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate((w.rotation * Math.PI) / 180);
    ctx.scale(w.scaleX, w.scaleY);
    const ox = -sprite.width * sprite.pivotX;
    const oy = -sprite.height * sprite.pivotY;
    const asset = sprite.imageId
      ? project.images.find((i) => i.id === sprite.imageId)
      : null;
    const img = asset ? getImage(asset) : null;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, ox, oy, sprite.width, sprite.height);
    } else {
      roundRect(ctx, ox, oy, sprite.width, sprite.height, 10);
      ctx.fillStyle = sprite.fill;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (selectionKind === "sprite" && selectionId === sprite.id) {
      ctx.strokeStyle = "#7ee0c3";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(ox - 2, oy - 2, sprite.width + 4, sprite.height + 4);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawBones(
  ctx: CanvasRenderingContext2D,
  bones: Bone[],
  world: Map<string, WorldTransform>,
  selectionId: string | null,
  selectionKind: "bone" | "sprite" | null,
) {
  for (const bone of bones) {
    const w = world.get(bone.id);
    if (!w) continue;
    const selected = selectionKind === "bone" && selectionId === bone.id;
    ctx.save();
    ctx.lineWidth = selected ? 3.5 : 2.2;
    ctx.strokeStyle = selected ? "#7ee0c3" : bone.color;
    ctx.fillStyle = selected ? "#7ee0c3" : bone.color;

    // bone shape
    const dx = w.tipX - w.worldX;
    const dy = w.tipY - w.worldY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mid = 0.22;
    const spread = Math.min(8, len * 0.18);
    ctx.beginPath();
    ctx.moveTo(w.worldX, w.worldY);
    ctx.lineTo(
      w.worldX + dx * mid + nx * spread,
      w.worldY + dy * mid + ny * spread,
    );
    ctx.lineTo(w.tipX, w.tipY);
    ctx.lineTo(
      w.worldX + dx * mid - nx * spread,
      w.worldY + dy * mid - ny * spread,
    );
    ctx.closePath();
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = selected ? 0.35 : 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;

    // joints
    ctx.beginPath();
    ctx.arc(w.worldX, w.worldY, selected ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w.tipX, w.tipY, 3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fill();
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawExportFrame(
  canvas: HTMLCanvasElement,
  project: Project,
  time: number,
  animation?: Animation | null,
) {
  const ctx = canvas.getContext("2d")!;
  const w = project.camera.width;
  const h = project.camera.height;
  canvas.width = w;
  canvas.height = h;
  drawScene(ctx, project, {
    time,
    useAnimation: true,
    showGrid: false,
    showBones: false,
    showCamera: false,
    onionSkin: false,
    selectionId: null,
    selectionKind: null,
    animation: animation ?? null,
    cam: { zoom: 1, panX: 0, panY: 0, width: w, height: h },
  });
}
