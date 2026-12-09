import { GIFEncoder, quantize, applyPalette } from "gifenc";
import type { Project } from "../../types";
import { type ExportSource, renderFrameBitmaps } from "./frames";
import { toArrayBuffer } from "./zip";

export async function exportGif(
  project: Project,
  source: ExportSource,
  opts?: {
    onProgress?: (ratio: number) => void;
    /** Cap side length for smaller GIFs */
    maxSide?: number;
  },
): Promise<Blob> {
  const maxSide = opts?.maxSide ?? 480;
  const cam = Math.max(project.camera.width, project.camera.height);
  const scale = cam > maxSide ? maxSide / cam : 1;

  const { width, height, frames } = await renderFrameBitmaps(project, source, {
    scale,
    onProgress: (r) => opts?.onProgress?.(r * 0.85),
  });

  const gif = GIFEncoder();
  const delay = Math.max(2, Math.round(1000 / source.fps / 10)); // gifenc delay in 1/100s

  for (let i = 0; i < frames.length; i++) {
    const rgba = frames[i].data;
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, {
      palette,
      delay,
      repeat: i === 0 ? 0 : undefined,
    });
    opts?.onProgress?.(0.85 + (0.15 * (i + 1)) / frames.length);
    if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  gif.finish();
  return new Blob([toArrayBuffer(gif.bytes())], { type: "image/gif" });
}
