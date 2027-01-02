import { ProjectState, CameraSettings } from "./types";
import { computeWorldTransforms } from "./transforms";
import { getInterpolatedBones } from "./interpolation";
import { drawScene } from "./canvas";

export interface ExportOptions {
  format: "png" | "gif" | "webm";
  width: number;
  height: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  transparent: boolean;
  onProgress?: (pct: number, label: string) => void;
}

/** Render one frame of the animation to an offscreen canvas using the camera rect. */
function renderFrame(
  state: ProjectState,
  frame: number,
  width: number,
  height: number,
  transparent: boolean
): HTMLCanvasElement {
  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d")!;

  // Camera world rect
  const cam = state.camera;
  const camRad = (cam.rotation * Math.PI) / 180;

  // Build a fake state that positions the viewport to match the camera exactly
  const renderState: ProjectState = {
    ...state,
    zoom: width / cam.width,
    panX: -cam.x * (width / cam.width),
    panY: -cam.y * (width / cam.width),
    showGrid: false,
    background: transparent
      ? { ...state.background, type: "transparent" }
      : state.background,
  };

  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  const displayBones = anim
    ? getInterpolatedBones(state.entity.bones, anim, frame)
    : state.entity.bones;
  const wts = computeWorldTransforms(displayBones);

  drawScene(ctx, width, height, renderState, wts);
  return offscreen;
}

/** Download a data URL or blob as a file */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Export a single PNG frame */
export async function exportPNG(state: ProjectState, opts: ExportOptions) {
  const canvas = renderFrame(state, opts.startFrame, opts.width, opts.height, opts.transparent);
  opts.onProgress?.(50, "Rendering frame...");
  canvas.toBlob(blob => {
    if (blob) {
      const animName = state.entity.animations.find(a => a.id === state.activeAnimationId)?.name ?? "frame";
      downloadBlob(blob, `${state.entity.name}_${animName}_f${opts.startFrame}.png`);
    }
    opts.onProgress?.(100, "Done");
  }, "image/png");
}

/** Export an animated GIF using gifenc */
export async function exportGIF(state: ProjectState, opts: ExportOptions) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");

  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  const totalFrames = opts.endFrame - opts.startFrame + 1;
  const msPerFrame = Math.round(1000 / opts.fps);
  const centisecs = Math.round(msPerFrame / 10);

  const gif = GIFEncoder();

  for (let i = 0; i < totalFrames; i++) {
    const frame = opts.startFrame + i;
    opts.onProgress?.(Math.round((i / totalFrames) * 90), `Encoding frame ${i + 1}/${totalFrames}...`);

    const canvas = renderFrame(state, frame, opts.width, opts.height, opts.transparent);
    const ctx = canvas.getContext("2d")!;
    const imageData = ctx.getImageData(0, 0, opts.width, opts.height);
    const { data } = imageData;

    const palette = quantize(data, 256, { format: "rgba4444" });
    const index = applyPalette(data, palette);

    gif.writeFrame(index, opts.width, opts.height, {
      palette,
      delay: centisecs,
      dispose: 2,
      transparent: opts.transparent,
    });

    // Yield to avoid blocking
    await new Promise(r => setTimeout(r, 0));
  }

  gif.finish();
  const bytes = gif.bytesView();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "image/gif" });
  const animName = anim?.name ?? "anim";
  downloadBlob(blob, `${state.entity.name}_${animName}.gif`);
  opts.onProgress?.(100, "Done");
}

/** Export a WebM video using MediaRecorder */
export async function exportWebM(state: ProjectState, opts: ExportOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
    const totalFrames = opts.endFrame - opts.startFrame + 1;
    const msPerFrame = 1000 / opts.fps;

    const offscreen = document.createElement("canvas");
    offscreen.width = opts.width;
    offscreen.height = opts.height;
    const ctx = offscreen.getContext("2d")!;

    const stream = offscreen.captureStream(opts.fps);
    const chunks: BlobPart[] = [];

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm";

    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
    recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const animName = anim?.name ?? "anim";
      downloadBlob(blob, `${state.entity.name}_${animName}.webm`);
      opts.onProgress?.(100, "Done");
      resolve();
    };
    recorder.onerror = () => reject(new Error("MediaRecorder error"));

    recorder.start();

    let frameIdx = 0;
    const drawNextFrame = () => {
      if (frameIdx >= totalFrames) {
        setTimeout(() => recorder.stop(), 100);
        return;
      }
      const frame = opts.startFrame + frameIdx;
      opts.onProgress?.(Math.round((frameIdx / totalFrames) * 90), `Encoding frame ${frameIdx + 1}/${totalFrames}...`);

      const frameCanvas = renderFrame(state, frame, opts.width, opts.height, false);
      ctx.clearRect(0, 0, opts.width, opts.height);
      ctx.drawImage(frameCanvas, 0, 0);
      frameIdx++;
      setTimeout(drawNextFrame, msPerFrame);
    };

    drawNextFrame();
  });
}
