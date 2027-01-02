import { AudioAsset, AudioClip, ProjectState } from "./types";
import { resolveView } from "./resolve";

const buffers = new Map<string, AudioBuffer>();
let context: AudioContext | null = null;
let sources: AudioBufferSourceNode[] = [];

function getContext(): AudioContext {
  if (!context) context = new AudioContext();
  return context;
}

export async function decodeAudioAsset(asset: AudioAsset): Promise<AudioBuffer> {
  const cached = buffers.get(asset.id);
  if (cached) return cached;
  const ctx = getContext();
  const response = await fetch(asset.dataUrl);
  const data = await response.arrayBuffer();
  const buffer = await ctx.decodeAudioData(data.slice(0));
  buffers.set(asset.id, buffer);
  return buffer;
}

export async function readAudioFile(file: File): Promise<{ dataUrl: string; duration: number; name: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read audio"));
    reader.readAsDataURL(file);
  });
  const ctx = getContext();
  const raw = await file.arrayBuffer();
  const buffer = await ctx.decodeAudioData(raw.slice(0));
  return { dataUrl, duration: buffer.duration, name: file.name.replace(/\.[^.]+$/, "") || "audio" };
}

function clipsForState(state: ProjectState): { clips: AudioClip[]; fps: number; frame: number } {
  const view = resolveView(state);
  if (state.playMode === "scene") {
    const scene = state.scenes.find(item => item.id === state.activeSceneId);
    return { clips: [...(scene?.audioClips ?? []), ...(view.anim?.audioClips ?? [])], fps: view.fps, frame: state.currentFrame };
  }
  return { clips: view.anim?.audioClips ?? [], fps: view.fps, frame: view.frame };
}

export function stopAudioPlayback() {
  for (const source of sources) {
    try { source.stop(); } catch { /* already stopped */ }
  }
  sources = [];
}

export async function startAudioPlayback(state: ProjectState) {
  stopAudioPlayback();
  const ctx = getContext();
  if (ctx.state === "suspended") await ctx.resume();
  const { clips, fps, frame } = clipsForState(state);
  const now = ctx.currentTime;
  const timeSec = frame / Math.max(1, fps);

  for (const clip of clips) {
    const asset = state.audioAssets.find(item => item.id === clip.assetId);
    if (!asset) continue;
    const buffer = await decodeAudioAsset(asset);
    const clipStart = clip.start / Math.max(1, fps);
    const clipDur = clip.duration > 0 ? clip.duration / Math.max(1, fps) : Math.max(0, buffer.duration - clip.offset);
    const clipEnd = clipStart + clipDur;
    if (timeSec >= clipEnd) continue;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = clip.volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    const when = now + Math.max(0, clipStart - timeSec);
    const offset = clip.offset + Math.max(0, timeSec - clipStart);
    const remain = Math.max(0.01, clipEnd - Math.max(timeSec, clipStart));
    source.start(when, offset, remain);
    sources.push(source);
  }
}

export async function mixAudioBuffer(
  state: ProjectState,
  startFrame: number,
  endFrame: number,
  fps: number,
  sampleRate = 48000,
): Promise<AudioBuffer | null> {
  const duration = Math.max(0.05, (endFrame - startFrame + 1) / Math.max(1, fps));
  const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const { clips } = clipsForState({ ...state, currentFrame: startFrame });
  if (!clips.length || !state.audioAssets.length) return null;

  let mixed = false;
  for (const clip of clips) {
    const asset = state.audioAssets.find(item => item.id === clip.assetId);
    if (!asset) continue;
    const buffer = await decodeAudioAsset(asset);
    const clipStart = clip.start / Math.max(1, fps);
    const exportStart = startFrame / Math.max(1, fps);
    const clipDur = clip.duration > 0 ? clip.duration / Math.max(1, fps) : Math.max(0, buffer.duration - clip.offset);
    const source = offline.createBufferSource();
    const gain = offline.createGain();
    source.buffer = buffer;
    gain.gain.value = clip.volume;
    source.connect(gain);
    gain.connect(offline.destination);
    const when = Math.max(0, clipStart - exportStart);
    const offset = clip.offset + Math.max(0, exportStart - clipStart);
    const remain = Math.max(0, Math.min(clipDur - Math.max(0, exportStart - clipStart), duration - when));
    if (remain <= 0) continue;
    source.start(when, Math.min(offset, Math.max(0, buffer.duration - 0.01)), remain);
    mixed = true;
  }
  if (!mixed) return null;
  return offline.startRendering();
}
