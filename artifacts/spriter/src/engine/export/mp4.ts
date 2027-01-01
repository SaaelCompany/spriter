import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import type { Project } from "../../types";
import { type ExportSource, renderFrameCanvases } from "./frames";

function pickAvcCodec(width: number, height: number): string {
  // Baseline / Main profiles commonly supported by Chrome WebCodecs
  const candidates = [
    "avc1.42001f", // Baseline 3.1
    "avc1.4d001f", // Main 3.1
    "avc1.64001f", // High 3.1
  ];
  for (const codec of candidates) {
    // isConfigSupported is async; we probe sync-ish via known-good baseline first
    void width;
    void height;
    return codec;
  }
  return candidates[0];
}

export function canExportMp4(): boolean {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
}

export async function exportMp4(
  project: Project,
  source: ExportSource,
  opts?: { onProgress?: (ratio: number) => void },
): Promise<Blob> {
  if (!canExportMp4()) {
    throw new Error(
      "MP4/H.264 недоступен в этом браузере (нужен WebCodecs). Используйте GIF или спрайт-лист.",
    );
  }

  const { width, height, canvases } = await renderFrameCanvases(
    project,
    source,
    { onProgress: (r) => opts?.onProgress?.(r * 0.4) },
  );

  // Even dimensions required by many H.264 encoders
  const encW = width - (width % 2);
  const encH = height - (height % 2);
  if (encW < 2 || encH < 2) {
    throw new Error("Слишком маленький кадр камеры для MP4");
  }

  const codec = pickAvcCodec(encW, encH);
  const support = await VideoEncoder.isConfigSupported({
    codec,
    width: encW,
    height: encH,
    bitrate: Math.max(800_000, encW * encH * 4),
    framerate: source.fps,
    avc: { format: "avc" },
  });
  if (!support.supported) {
    throw new Error(
      "H.264 VideoEncoder не поддерживается. Попробуйте Chrome/Edge или экспорт GIF/Sheet.",
    );
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: "avc",
      width: encW,
      height: encH,
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e;
    },
  });

  encoder.configure({
    codec,
    width: encW,
    height: encH,
    bitrate: Math.max(800_000, encW * encH * 4),
    framerate: source.fps,
    avc: { format: "avc" },
  });

  const frameDuration = 1_000_000 / source.fps; // µs
  for (let i = 0; i < canvases.length; i++) {
    if (encoderError) throw encoderError;
    const src = canvases[i];
    let frameCanvas = src;
    if (src.width !== encW || src.height !== encH) {
      frameCanvas = document.createElement("canvas");
      frameCanvas.width = encW;
      frameCanvas.height = encH;
      const ctx = frameCanvas.getContext("2d")!;
      ctx.drawImage(src, 0, 0, encW, encH);
    }
    const frame = new VideoFrame(frameCanvas, {
      timestamp: Math.round(i * frameDuration),
      duration: Math.round(frameDuration),
    });
    encoder.encode(frame, { keyFrame: i % Math.max(1, source.fps) === 0 });
    frame.close();
    opts?.onProgress?.(0.4 + (0.55 * (i + 1)) / canvases.length);
    if (i % 2 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  await encoder.flush();
  if (encoderError) throw encoderError;
  encoder.close();
  muxer.finalize();
  opts?.onProgress?.(1);

  const { buffer } = muxer.target;
  return new Blob([buffer], { type: "video/mp4" });
}
