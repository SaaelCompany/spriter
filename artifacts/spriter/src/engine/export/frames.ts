import type { Animation, Project } from "../../types";
import { drawExportFrame } from "../render";

export type FrameResolver = (globalTimeMs: number) => {
  time: number;
  animation: Animation;
};

export type ExportSource = {
  duration: number;
  fps: number;
  resolve: FrameResolver;
};

export async function renderFrameBitmaps(
  project: Project,
  source: ExportSource,
  opts?: {
    onProgress?: (ratio: number) => void;
    maxFrames?: number;
    /** Scale down for GIF etc. (1 = full camera size) */
    scale?: number;
  },
): Promise<{
  width: number;
  height: number;
  frames: ImageData[];
  canvas: HTMLCanvasElement;
}> {
  const scale = opts?.scale ?? 1;
  const fullW = project.camera.width;
  const fullH = project.camera.height;
  const width = Math.max(1, Math.round(fullW * scale));
  const height = Math.max(1, Math.round(fullH * scale));

  const canvas = document.createElement("canvas");
  const frameCount = Math.max(
    1,
    Math.min(
      opts?.maxFrames ?? Infinity,
      Math.round((source.duration / 1000) * source.fps),
    ),
  );

  const frames: ImageData[] = [];
  for (let i = 0; i < frameCount; i++) {
    // i/frameCount keeps last sample just before end (loop-friendly)
    const t = (i / frameCount) * source.duration;
    const { time, animation } = source.resolve(t);
    drawExportFrame(canvas, project, time, animation);
    let data: ImageData;
    if (scale !== 1) {
      const scaled = document.createElement("canvas");
      scaled.width = width;
      scaled.height = height;
      const sctx = scaled.getContext("2d")!;
      sctx.imageSmoothingEnabled = true;
      sctx.drawImage(canvas, 0, 0, width, height);
      data = sctx.getImageData(0, 0, width, height);
    } else {
      const ctx = canvas.getContext("2d")!;
      data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
    frames.push(data);
    opts?.onProgress?.((i + 1) / frameCount);
    if (i % 4 === 0) await yieldToUi();
  }

  return { width, height, frames, canvas };
}

export async function renderFrameCanvases(
  project: Project,
  source: ExportSource,
  opts?: {
    onProgress?: (ratio: number) => void;
  },
): Promise<{ width: number; height: number; canvases: HTMLCanvasElement[] }> {
  const width = project.camera.width;
  const height = project.camera.height;
  const frameCount = Math.max(
    1,
    Math.round((source.duration / 1000) * source.fps),
  );
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 0; i < frameCount; i++) {
    const t = (i / frameCount) * source.duration;
    const { time, animation } = source.resolve(t);
    const canvas = document.createElement("canvas");
    drawExportFrame(canvas, project, time, animation);
    canvases.push(canvas);
    opts?.onProgress?.((i + 1) / frameCount);
    if (i % 4 === 0) await yieldToUi();
  }
  return { width, height, canvases };
}

function yieldToUi() {
  return new Promise<void>((r) => setTimeout(r, 0));
}
