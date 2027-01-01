import type { Project } from "../../types";
import { type ExportSource, renderFrameCanvases } from "./frames";
import { buildZip, canvasToPngBytes, textToBytes } from "./zip";

export async function exportPngZip(
  project: Project,
  source: ExportSource,
  baseName: string,
  opts?: { onProgress?: (ratio: number) => void },
): Promise<Blob> {
  const { width, height, canvases } = await renderFrameCanvases(
    project,
    source,
    { onProgress: (r) => opts?.onProgress?.(r * 0.7) },
  );

  const entries = [];
  for (let i = 0; i < canvases.length; i++) {
    const name = `frames/${baseName}_${String(i).padStart(4, "0")}.png`;
    entries.push({ name, data: await canvasToPngBytes(canvases[i]) });
    opts?.onProgress?.(0.7 + (0.25 * (i + 1)) / canvases.length);
  }

  entries.push({
    name: "sequence.json",
    data: textToBytes(
      JSON.stringify(
        {
          name: baseName,
          width,
          height,
          fps: source.fps,
          durationMs: source.duration,
          frameCount: canvases.length,
          pattern: `frames/${baseName}_####.png`,
        },
        null,
        2,
      ),
    ),
  });

  opts?.onProgress?.(1);
  return buildZip(entries);
}
