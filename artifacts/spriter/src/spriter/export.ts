import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { ProjectState } from "./types";
import { computeWorldTransforms } from "./transforms";
import { drawScene } from "./canvas";
import { resolveView } from "./resolve";
import { collectProjectImages, preloadImages } from "./imageCache";
import { buildZip } from "./zip";
import { mixAudioBuffer } from "./audio";

export interface ExportOptions {
  format: "png" | "gif" | "webm" | "mp4" | "pngseq";
  width: number;
  height: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  transparent: boolean;
  onProgress?: (pct: number, label: string) => void;
}

function even(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

async function prepare(state: ProjectState) {
  await preloadImages(collectProjectImages(state));
}

function renderFrame(
  state: ProjectState,
  frame: number,
  width: number,
  height: number,
  transparent: boolean,
): HTMLCanvasElement {
  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d")!;
  const framed: ProjectState = { ...state, currentFrame: frame, isPlaying: false, showGrid: false };
  const view = resolveView(framed);
  const renderState: ProjectState = {
    ...framed,
    background: transparent ? { ...state.background, type: "transparent" } : state.background,
    showBones: false,
    selectedBoneId: null,
    selectedSlotId: null,
    selectedCamera: false,
  };
  const wts = computeWorldTransforms(view.bones);
  drawScene(ctx, width, height, renderState, wts, {
    overlay: false,
    cameraFrame: view.camera,
    camera: view.camera,
    bones: view.bones,
    slots: view.slots,
    frame: view.frame,
    mouth: view.mouth,
  });
  return offscreen;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function exportName(state: ProjectState): string {
  if (state.playMode === "scene") {
    return state.scenes.find(scene => scene.id === state.activeSceneId)?.name ?? "scene";
  }
  return state.entity.animations.find(a => a.id === state.activeAnimationId)?.name ?? "anim";
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encode failed");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportPNG(state: ProjectState, opts: ExportOptions) {
  await prepare(state);
  opts.onProgress?.(40, "Rendering frame...");
  const canvas = renderFrame(state, opts.startFrame, opts.width, opts.height, opts.transparent);
  canvas.toBlob(blob => {
    if (blob) downloadBlob(blob, `${state.entity.name}_${exportName(state)}_f${opts.startFrame}.png`);
    opts.onProgress?.(100, "Done");
  }, "image/png");
}

export async function exportGIF(state: ProjectState, opts: ExportOptions) {
  await prepare(state);
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const totalFrames = opts.endFrame - opts.startFrame + 1;
  const centisecs = Math.round(1000 / opts.fps / 10);
  const gif = GIFEncoder();

  for (let i = 0; i < totalFrames; i++) {
    const frame = opts.startFrame + i;
    opts.onProgress?.(Math.round((i / totalFrames) * 90), `Encoding frame ${i + 1}/${totalFrames}...`);
    const canvas = renderFrame(state, frame, opts.width, opts.height, opts.transparent);
    const ctx = canvas.getContext("2d")!;
    const { data } = ctx.getImageData(0, 0, opts.width, opts.height);
    const palette = quantize(data, 256, { format: "rgba4444" });
    const index = applyPalette(data, palette);
    gif.writeFrame(index, opts.width, opts.height, {
      palette,
      delay: Math.max(1, centisecs),
      dispose: 2,
      transparent: opts.transparent,
    });
    await new Promise(r => setTimeout(r, 0));
  }

  gif.finish();
  const bytes = gif.bytesView();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  downloadBlob(new Blob([copy], { type: "image/gif" }), `${state.entity.name}_${exportName(state)}.gif`);
  opts.onProgress?.(100, "Done");
}

export async function exportPNGSequence(state: ProjectState, opts: ExportOptions) {
  await prepare(state);
  const totalFrames = opts.endFrame - opts.startFrame + 1;
  const files: { name: string; data: Uint8Array }[] = [];
  for (let i = 0; i < totalFrames; i++) {
    const frame = opts.startFrame + i;
    opts.onProgress?.(Math.round((i / totalFrames) * 90), `Rendering PNG ${i + 1}/${totalFrames}...`);
    const canvas = renderFrame(state, frame, opts.width, opts.height, opts.transparent);
    files.push({
      name: `${exportName(state)}_${String(frame).padStart(4, "0")}.png`,
      data: await canvasToPngBytes(canvas),
    });
    await new Promise(r => setTimeout(r, 0));
  }
  downloadBlob(buildZip(files), `${state.entity.name}_${exportName(state)}_png.zip`);
  opts.onProgress?.(100, "Done");
}

export async function exportWebM(state: ProjectState, opts: ExportOptions): Promise<void> {
  await prepare(state);
  return new Promise((resolve, reject) => {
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
      downloadBlob(new Blob(chunks, { type: "video/webm" }), `${state.entity.name}_${exportName(state)}.webm`);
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
      opts.onProgress?.(Math.round((frameIdx / totalFrames) * 90), `Encoding frame ${frameIdx + 1}/${totalFrames}...`);
      const frameCanvas = renderFrame(state, opts.startFrame + frameIdx, opts.width, opts.height, false);
      ctx.clearRect(0, 0, opts.width, opts.height);
      ctx.drawImage(frameCanvas, 0, 0);
      frameIdx++;
      setTimeout(drawNextFrame, msPerFrame);
    };
    drawNextFrame();
  });
}

async function pickAudioConfig(buffer: AudioBuffer): Promise<{ config: AudioEncoderConfig; muxCodec: "aac" | "opus" } | null> {
  if (typeof AudioEncoder === "undefined") return null;
  const candidates: { config: AudioEncoderConfig; muxCodec: "aac" | "opus" }[] = [
    { muxCodec: "aac", config: { codec: "mp4a.40.2", sampleRate: buffer.sampleRate, numberOfChannels: buffer.numberOfChannels, bitrate: 128000 } },
    { muxCodec: "opus", config: { codec: "opus", sampleRate: buffer.sampleRate, numberOfChannels: buffer.numberOfChannels, bitrate: 128000 } },
  ];
  for (const candidate of candidates) {
    const support = await AudioEncoder.isConfigSupported(candidate.config);
    if (support.supported) return candidate;
  }
  return null;
}

async function encodeAudioTrack(
  muxer: Muxer<ArrayBufferTarget>,
  buffer: AudioBuffer,
  config: AudioEncoderConfig,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const encoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: err => reject(err),
    });
    encoder.configure(config);
    const channels = buffer.numberOfChannels;
    const frames = buffer.length;
    const planar = new Float32Array(frames * channels);
    for (let c = 0; c < channels; c++) planar.set(buffer.getChannelData(c), c * frames);
    const audioData = new AudioData({
      format: "f32-planar",
      sampleRate: buffer.sampleRate,
      numberOfFrames: frames,
      numberOfChannels: channels,
      timestamp: 0,
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();
    encoder.flush().then(() => { encoder.close(); resolve(); }).catch(reject);
  });
}

export async function exportMP4(state: ProjectState, opts: ExportOptions): Promise<void> {
  if (typeof VideoEncoder === "undefined") {
    throw new Error("This browser cannot encode H.264. Use Chrome or Edge, or export WebM.");
  }
  await prepare(state);
  const width = even(opts.width);
  const height = even(opts.height);
  const totalFrames = opts.endFrame - opts.startFrame + 1;
  const codecCandidates = ["avc1.42001f", "avc1.4d001f", "avc1.640028"];
  let codec = "";
  for (const candidate of codecCandidates) {
    const support = await VideoEncoder.isConfigSupported({
      codec: candidate, width, height, bitrate: 4_000_000, framerate: opts.fps,
    });
    if (support.supported) { codec = candidate; break; }
  }
  if (!codec) throw new Error("H.264 encoder is not available in this browser.");

  const mixed = await mixAudioBuffer(state, opts.startFrame, opts.endFrame, opts.fps);
  const audioPick = mixed ? await pickAudioConfig(mixed) : null;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width, height, frameRate: opts.fps },
    audio: mixed && audioPick ? {
      codec: audioPick.muxCodec,
      numberOfChannels: mixed.numberOfChannels,
      sampleRate: mixed.sampleRate,
    } : undefined,
    fastStart: "in-memory",
  });

  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: err => { throw err; },
  });
  encoder.configure({ codec, width, height, bitrate: 4_000_000, framerate: opts.fps });

  const frameDuration = Math.round(1_000_000 / opts.fps);
  for (let i = 0; i < totalFrames; i++) {
    opts.onProgress?.(Math.round((i / totalFrames) * 85), `Encoding MP4 frame ${i + 1}/${totalFrames}...`);
    const canvas = renderFrame(state, opts.startFrame + i, width, height, false);
    const videoFrame = new VideoFrame(canvas, { timestamp: i * frameDuration, duration: frameDuration });
    encoder.encode(videoFrame, { keyFrame: i % Math.max(1, opts.fps) === 0 });
    videoFrame.close();
    if (encoder.encodeQueueSize > 4) await encoder.flush();
  }
  await encoder.flush();
  encoder.close();

  if (mixed && audioPick) {
    opts.onProgress?.(90, "Encoding audio...");
    await encodeAudioTrack(muxer, mixed, audioPick.config);
  }

  muxer.finalize();
  downloadBlob(new Blob([target.buffer], { type: "video/mp4" }), `${state.entity.name}_${exportName(state)}.mp4`);
  opts.onProgress?.(100, "Done");
}
