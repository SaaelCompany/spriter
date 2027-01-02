import { ProjectState, WorldTransform, SpriteSlot, BackgroundSettings, CameraSettings } from "./types";
import { degToRad, computeWorldTransforms } from "./transforms";
import { getInterpolatedBones } from "./interpolation";

const DEFAULT_BG: BackgroundSettings = { type: "color", color: "#1a1a2e", color2: "#0a0a1a", gradientAngle: 180, image: null };
const DEFAULT_CAM: CameraSettings = { x: 0, y: -100, width: 400, height: 300, rotation: 0, visible: true };
const DEFAULT_ONION = { enabled: false, before: 2, after: 2, step: 2, opacity: 0.4 };

export function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: ProjectState,
  worldTransforms: Record<string, WorldTransform>
) {
  ctx.clearRect(0, 0, width, height);

  const bg: BackgroundSettings = state.background ?? DEFAULT_BG;
  const camera: CameraSettings = state.camera ?? DEFAULT_CAM;

  drawBackground(ctx, width, height, bg);

  ctx.save();
  ctx.translate(width / 2 + state.panX, height / 2 + state.panY);
  ctx.scale(state.zoom, state.zoom);

  if (state.showGrid) drawGrid(ctx, width, height, state.zoom, state.panX, state.panY);

  // Origin crosshair
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 1 / state.zoom;
  ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
  ctx.beginPath();
  ctx.moveTo(-5000, 0); ctx.lineTo(5000, 0);
  ctx.moveTo(0, -5000); ctx.lineTo(0, 5000);
  ctx.stroke();
  ctx.setLineDash([]);

  // ── Onion skinning ──────────────────────────────────────────────────────────
  const os = state.onionSkin ?? DEFAULT_ONION;
  if (os.enabled && !state.isPlaying) {
    const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
    if (anim && anim.boneTimelines.length > 0) {
      const totalFrames = os.before + os.after;

      // Past frames — blue tint
      for (let i = os.before; i >= 1; i--) {
        const ghostFrame = state.currentFrame - i * os.step;
        if (ghostFrame < 0 && !anim.loop) continue;
        const loopedFrame = anim.loop
          ? ((ghostFrame % anim.length) + anim.length) % anim.length
          : Math.max(0, ghostFrame);
        const alpha = (os.opacity * (os.before - i + 1)) / (totalFrames || 1);
        const ghostBones = getInterpolatedBones(state.entity.bones, anim, loopedFrame);
        const ghostWts = computeWorldTransforms(ghostBones);
        drawGhostSkeleton(ctx, state.entity.bones, ghostWts, "#4488ff", alpha, state.zoom);
      }

      // Future frames — orange tint
      for (let i = 1; i <= os.after; i++) {
        const ghostFrame = state.currentFrame + i * os.step;
        const maxFrame = anim.length;
        if (ghostFrame > maxFrame && !anim.loop) continue;
        const loopedFrame = anim.loop ? ghostFrame % anim.length : Math.min(maxFrame, ghostFrame);
        const alpha = (os.opacity * (os.after - i + 1)) / (totalFrames || 1);
        const ghostBones = getInterpolatedBones(state.entity.bones, anim, loopedFrame);
        const ghostWts = computeWorldTransforms(ghostBones);
        drawGhostSkeleton(ctx, state.entity.bones, ghostWts, "#ff8844", alpha, state.zoom);
      }
    }
  }
  // ────────────────────────────────────────────────────────────────────────────

  // Bone connections
  for (const bone of state.entity.bones) {
    if (!bone.parentId) continue;
    const childWt = worldTransforms[bone.id];
    const parentWt = worldTransforms[bone.parentId];
    if (!childWt || !parentWt) continue;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1 / state.zoom;
    ctx.beginPath();
    ctx.moveTo(parentWt.x, parentWt.y);
    ctx.lineTo(childWt.x, childWt.y);
    ctx.stroke();
  }

  // Sprite slots (sorted by zIndex)
  const sortedSlots = [...state.entity.spriteSlots].sort((a, b) => a.zIndex - b.zIndex);
  const identityWt: WorldTransform = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 };
  for (const slot of sortedSlots) {
    const boneWt = slot.boneId ? worldTransforms[slot.boneId] : identityWt;
    if (!boneWt) continue;
    drawSprite(ctx, slot, boneWt, state.selectedSlotId === slot.id, state.zoom);
  }

  // Bones
  for (const bone of state.entity.bones) {
    const wt = worldTransforms[bone.id];
    if (!wt) continue;
    drawBone(ctx, wt, bone.color, state.selectedBoneId === bone.id, state.zoom);
  }

  // Camera rect overlay
  if (camera.visible) drawCameraRect(ctx, camera, state.zoom);

  ctx.restore();
}

/** Draw semi-transparent ghost skeleton for onion skinning */
function drawGhostSkeleton(
  ctx: CanvasRenderingContext2D,
  bones: ProjectState["entity"]["bones"],
  wts: Record<string, WorldTransform>,
  tint: string,
  alpha: number,
  zoom: number
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  for (const bone of bones) {
    const wt = wts[bone.id];
    if (!wt) continue;

    // Bone connection line
    if (bone.parentId) {
      const parentWt = wts[bone.parentId];
      if (parentWt) {
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(parentWt.x, parentWt.y);
        ctx.lineTo(wt.x, wt.y);
        ctx.stroke();
      }
    }

    // Ghost bone shape (outline only)
    ctx.save();
    ctx.translate(wt.x, wt.y);
    ctx.rotate(degToRad(wt.rotation));
    ctx.scale(wt.scaleX, wt.scaleY);

    const length = wt.length || 50;
    const hw = Math.max(5, length * 0.14);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(hw, -hw * 0.4);
    ctx.lineTo(length, 0);
    ctx.lineTo(hw, hw * 0.4);
    ctx.closePath();
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.5 / zoom;
    ctx.stroke();

    // Joint dot
    ctx.beginPath();
    ctx.arc(0, 0, 2.5 / zoom, 0, Math.PI * 2);
    ctx.fillStyle = tint;
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, bg: BackgroundSettings) {
  if (bg.type === "transparent") {
    const tileSize = 20;
    for (let y = 0; y < height; y += tileSize)
      for (let x = 0; x < width; x += tileSize) {
        ctx.fillStyle = ((Math.floor(x / tileSize) + Math.floor(y / tileSize)) % 2 === 0) ? "#2a2a2a" : "#1e1e1e";
        ctx.fillRect(x, y, tileSize, tileSize);
      }
    return;
  }
  if (bg.type === "color") { ctx.fillStyle = bg.color; ctx.fillRect(0, 0, width, height); return; }
  if (bg.type === "gradient") {
    const rad = degToRad(bg.gradientAngle);
    const cx = width / 2, cy = height / 2;
    const r = Math.sqrt(cx * cx + cy * cy);
    const grad = ctx.createLinearGradient(cx - Math.cos(rad) * r, cy - Math.sin(rad) * r, cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    grad.addColorStop(0, bg.color); grad.addColorStop(1, bg.color2);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height); return;
  }
  if (bg.type === "image" && bg.image) {
    const img = new Image();
    img.src = bg.image;
    if (img.complete && img.naturalWidth > 0) { ctx.drawImage(img, 0, 0, width, height); return; }
  }
  // Fallback
  const tileSize = 20;
  for (let y = 0; y < height; y += tileSize)
    for (let x = 0; x < width; x += tileSize) {
      ctx.fillStyle = ((Math.floor(x / tileSize) + Math.floor(y / tileSize)) % 2 === 0) ? "#2a2a2a" : "#1e1e1e";
      ctx.fillRect(x, y, tileSize, tileSize);
    }
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, panX: number, panY: number) {
  const gridSize = 50;
  const left = (-w / 2 - panX) / zoom, right = (w / 2 - panX) / zoom;
  const top = (-h / 2 - panY) / zoom, bottom = (h / 2 - panY) / zoom;
  const startX = Math.floor(left / gridSize) * gridSize;
  const startY = Math.floor(top / gridSize) * gridSize;
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  for (let x = startX; x < right; x += gridSize) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
  for (let y = startY; y < bottom; y += gridSize) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
  ctx.stroke();
}

function drawCameraRect(ctx: CanvasRenderingContext2D, cam: CameraSettings, zoom: number) {
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.rotate(degToRad(cam.rotation));
  const hw = cam.width / 2, hh = cam.height / 2;
  ctx.strokeStyle = "#4a9eff";
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([6 / zoom, 4 / zoom]);
  ctx.strokeRect(-hw, -hh, cam.width, cam.height);
  ctx.setLineDash([]);
  const cs = 10 / zoom;
  ctx.lineWidth = 2 / zoom;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][]) {
    const cx = sx * hw, cy = sy * hh;
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * cs); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * cs, cy);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(74,158,255,0.9)";
  ctx.font = `bold ${10 / zoom}px monospace`;
  ctx.textAlign = "left"; ctx.textBaseline = "bottom";
  ctx.fillText(`CAM ${cam.width}×${cam.height}`, -hw + 4 / zoom, -hh - 2 / zoom);
  ctx.restore();
}

function drawBone(ctx: CanvasRenderingContext2D, wt: WorldTransform, color: string, selected: boolean, zoom: number) {
  ctx.save();
  ctx.translate(wt.x, wt.y);
  ctx.rotate(degToRad(wt.rotation));
  ctx.scale(wt.scaleX, wt.scaleY);
  ctx.globalAlpha = wt.alpha;

  const length = wt.length || 50;
  const hw = Math.max(6, length * 0.16);

  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 4 / zoom;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(hw, -hw * 0.4);
  ctx.lineTo(length, 0);
  ctx.lineTo(hw, hw * 0.4);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 0, length, 0);
  grad.addColorStop(0, selected ? "#ffcc66" : color);
  grad.addColorStop(1, selected ? "#ff8822" : `${color}88`);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = selected ? "#ffffff" : "rgba(0,0,0,0.6)";
  ctx.lineWidth = (selected ? 1.5 : 0.8) / zoom;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 3 / zoom, 0, Math.PI * 2);
  ctx.fillStyle = selected ? "#fff" : "rgba(255,255,255,0.5)";
  ctx.fill();

  if (selected) {
    ctx.beginPath();
    ctx.arc(length, 0, 7 / zoom, 0, Math.PI * 2);
    ctx.strokeStyle = "#4a9eff";
    ctx.lineWidth = 1.5 / zoom;
    ctx.stroke();
    ctx.fillStyle = "rgba(74,158,255,0.3)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(length, 0, 14 / zoom, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.strokeStyle = "rgba(74,158,255,0.5)";
    ctx.lineWidth = 1 / zoom;
    ctx.stroke();
  }

  ctx.restore();
}

function drawSprite(ctx: CanvasRenderingContext2D, slot: SpriteSlot, boneWt: WorldTransform, selected: boolean, zoom: number) {
  ctx.save();
  ctx.translate(boneWt.x, boneWt.y);
  ctx.rotate(degToRad(boneWt.rotation + slot.rotation));
  ctx.scale(boneWt.scaleX * slot.scaleX, boneWt.scaleY * slot.scaleY);
  ctx.translate(slot.x, slot.y);
  ctx.globalAlpha = (boneWt.alpha ?? 1) * slot.alpha;

  if (slot.image) {
    const img = new Image();
    img.src = slot.image;
    if (img.complete && img.naturalWidth > 0) {
      const w = img.naturalWidth, h = img.naturalHeight;
      ctx.drawImage(img, -slot.pivotX * w, -slot.pivotY * h, w, h);
      if (selected) {
        ctx.strokeStyle = "#4a9eff";
        ctx.lineWidth = 1.5 / zoom;
        ctx.strokeRect(-slot.pivotX * w, -slot.pivotY * h, w, h);
      }
    }
  } else {
    const w = 60, h = 40;
    const px = -slot.pivotX * w, py = -slot.pivotY * h;
    ctx.fillStyle = selected ? "rgba(74,158,255,0.3)" : "rgba(100,100,160,0.25)";
    ctx.fillRect(px, py, w, h);
    ctx.strokeStyle = selected ? "#4a9eff" : "rgba(150,150,200,0.5)";
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([3 / zoom, 3 / zoom]);
    ctx.strokeRect(px, py, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(200,200,255,0.5)";
    ctx.font = `${9 / zoom}px monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(slot.name, px + w / 2, py + h / 2);
  }

  ctx.restore();
}
