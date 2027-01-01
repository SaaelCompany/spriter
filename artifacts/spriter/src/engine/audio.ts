import type {
  Animation,
  AudioAsset,
  AudioClip,
  Composition,
  Project,
} from "../types";
import {
  buildClipWindows,
  getActiveComposition,
} from "./composition";
import { uid } from "./math";

export type ScheduledAudio = {
  clip: AudioClip;
  asset: AudioAsset;
  /** Absolute timeline start (ms) */
  absStart: number;
};

const bufferCache = new Map<string, AudioBuffer>();

export function clipPlayDurationMs(clip: AudioClip, asset: AudioAsset): number {
  const end = clip.trimOut ?? asset.duration;
  return Math.max(0, end - clip.trimIn);
}

export function collectScheduledAudio(
  project: Project,
  playMode: "animation" | "composition",
  activeAnimation: Animation,
): ScheduledAudio[] {
  const out: ScheduledAudio[] = [];
  const pushClips = (clips: AudioClip[], offsetMs: number) => {
    for (const clip of clips) {
      const asset = project.audioAssets.find((a) => a.id === clip.assetId);
      if (!asset) continue;
      out.push({ clip, asset, absStart: offsetMs + clip.startTime });
    }
  };

  if (playMode === "animation") {
    pushClips(activeAnimation.audioClips ?? [], 0);
    return out;
  }

  const comp = getActiveComposition(project);
  pushClips(comp.audioClips ?? [], 0);
  for (const w of buildClipWindows(project, comp)) {
    pushClips(w.animation.audioClips ?? [], w.start);
  }
  return out;
}

export async function decodeAudioAsset(
  ctx: AudioContext | OfflineAudioContext,
  asset: AudioAsset,
): Promise<AudioBuffer> {
  const cached = bufferCache.get(asset.id);
  if (cached) return cached;
  const res = await fetch(asset.dataUrl);
  const arr = await res.arrayBuffer();
  const buffer = await ctx.decodeAudioData(arr.slice(0));
  bufferCache.set(asset.id, buffer);
  return buffer;
}

export function clearAudioBufferCache() {
  bufferCache.clear();
}

/** Live playback engine: schedule / stop clips against timeline. */
export class TimelineAudioPlayer {
  private ctx: AudioContext | null = null;
  private nodes: AudioBufferSourceNode[] = [];
  private playing = false;
  private epochMs = 0;
  private timelineAtStart = 0;

  private ensureCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  async start(
    project: Project,
    playMode: "animation" | "composition",
    animation: Animation,
    timelineMs: number,
  ) {
    await this.stop();
    const ctx = this.ensureCtx();
    if (ctx.state === "suspended") await ctx.resume();
    this.playing = true;
    this.timelineAtStart = timelineMs;
    this.epochMs = performance.now();
    const scheduled = collectScheduledAudio(project, playMode, animation);
    for (const item of scheduled) {
      if (item.clip.muted || item.clip.volume <= 0) continue;
      const dur = clipPlayDurationMs(item.clip, item.asset);
      if (dur <= 0) continue;
      const clipEnd = item.absStart + dur;
      if (timelineMs >= clipEnd) continue;

      const buffer = await decodeAudioAsset(ctx, item.asset);
      if (!this.playing) return;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = item.clip.volume;
      source.connect(gain);
      gain.connect(ctx.destination);

      const intoClip = Math.max(0, timelineMs - item.absStart);
      const offsetSec = (item.clip.trimIn + intoClip) / 1000;
      const remainSec = (dur - intoClip) / 1000;
      const when = ctx.currentTime + 0.02;
      try {
        source.start(when, offsetSec, remainSec);
        this.nodes.push(source);
      } catch {
        /* ignore invalid offset */
      }
    }
  }

  async stop() {
    this.playing = false;
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
      try {
        n.disconnect();
      } catch {
        /* */
      }
    }
    this.nodes = [];
  }

  /** Approximate synced timeline from wall clock (optional). */
  estimateTime(): number {
    return this.timelineAtStart + (performance.now() - this.epochMs);
  }
}

export async function readAudioFile(file: File): Promise<AudioAsset> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const ctx = new AudioContext();
  try {
    const res = await fetch(dataUrl);
    const arr = await res.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arr.slice(0));
    const asset: AudioAsset = {
      id: uid("aud"),
      name: file.name.replace(/\.[^.]+$/, ""),
      dataUrl,
      duration: Math.round(buffer.duration * 1000),
    };
    bufferCache.set(asset.id, buffer);
    return asset;
  } finally {
    await ctx.close();
  }
}

/** Short synthetic VO-like blip sequence for the demo project. */
export function createDemoSpeechAsset(): AudioAsset {
  const sampleRate = 22050;
  const durationSec = 1.15;
  const n = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(n);
  const notes = [
    { t: 0.05, f: 220, d: 0.12 },
    { t: 0.2, f: 280, d: 0.1 },
    { t: 0.35, f: 240, d: 0.14 },
    { t: 0.55, f: 320, d: 0.18 },
    { t: 0.8, f: 260, d: 0.22 },
  ];
  for (const note of notes) {
    const start = Math.floor(note.t * sampleRate);
    const len = Math.floor(note.d * sampleRate);
    for (let i = 0; i < len; i++) {
      const idx = start + i;
      if (idx >= n) break;
      const env = Math.sin((Math.PI * i) / len);
      samples[idx] +=
        Math.sin((2 * Math.PI * note.f * i) / sampleRate) * 0.28 * env;
    }
  }
  const dataUrl = encodeWavDataUrl(samples, sampleRate);
  return {
    id: uid("aud"),
    name: "Демо-реплика",
    dataUrl,
    duration: Math.round(durationSec * 1000),
  };
}

function encodeWavDataUrl(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Mix video canvas stream + project audio into a WebM blob.
 * Renders frames in real-time while audio plays through MediaStreamDestination.
 */
export async function recordWebmWithAudio(opts: {
  project: Project;
  playMode: "animation" | "composition";
  animation: Animation;
  durationMs: number;
  fps: number;
  drawFrame: (globalTimeMs: number) => void;
  canvas: HTMLCanvasElement;
  onProgress?: (ratio: number) => void;
}): Promise<Blob> {
  const {
    project,
    playMode,
    animation,
    durationMs,
    fps,
    drawFrame,
    canvas,
    onProgress,
  } = opts;

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const scheduled = collectScheduledAudio(project, playMode, animation);
  const sources: AudioBufferSourceNode[] = [];

  for (const item of scheduled) {
    if (item.clip.muted || item.clip.volume <= 0) continue;
    const dur = clipPlayDurationMs(item.clip, item.asset);
    if (dur <= 0) continue;
    const buffer = await decodeAudioAsset(audioCtx, item.asset);
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    const gain = audioCtx.createGain();
    gain.gain.value = item.clip.volume;
    source.connect(gain);
    gain.connect(dest);
    const when = audioCtx.currentTime + item.absStart / 1000 + 0.05;
    const offset = item.clip.trimIn / 1000;
    const playDur = dur / 1000;
    try {
      source.start(when, offset, playDur);
      sources.push(source);
    } catch {
      /* */
    }
  }

  drawFrame(0);
  const canvasStream = canvas.captureStream(fps);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";

  const recorder = new MediaRecorder(combined, { mimeType: mime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });

  if (audioCtx.state === "suspended") await audioCtx.resume();
  recorder.start(100);

  const frames = Math.max(1, Math.round((durationMs / 1000) * fps));
  const frameMs = 1000 / fps;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    const globalTime = (i / frames) * durationMs;
    drawFrame(globalTime);
    onProgress?.(i / frames);
    const target = t0 + i * frameMs;
    const wait = target - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  recorder.stop();
  for (const s of sources) {
    try {
      s.stop();
    } catch {
      /* */
    }
  }
  const blob = await stopped;
  await audioCtx.close();
  for (const track of combined.getTracks()) track.stop();
  return blob;
}

export function bakeAudioIntoComposition(
  project: Project,
  composition: Composition,
): { audioClips: AudioClip[]; audioAssets: AudioAsset[] } {
  // Assets stay on project; clips from each anim get offset — handled at playback.
  // For bake-to-animation we flatten into the baked anim in composition.bake.
  void project;
  void composition;
  return { audioClips: [], audioAssets: [] };
}
