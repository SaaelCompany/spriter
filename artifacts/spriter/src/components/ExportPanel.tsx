import { Film, Image } from "lucide-react";
import { useState } from "react";
import {
  compositionDuration,
  getActiveComposition,
  resolveCompositionTime,
} from "../engine/composition";
import { drawExportFrame } from "../engine/render";
import { useActiveAnimation, useStore } from "../store";

export function ExportPanel() {
  const { state } = useStore();
  const anim = useActiveAnimation();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const exportSource = () => {
    if (state.playMode === "composition") {
      const comp = getActiveComposition(state.project);
      const duration = compositionDuration(state.project, comp);
      const fps = anim.fps;
      return {
        duration,
        fps,
        resolve: (time: number) => {
          const resolved = resolveCompositionTime(state.project, comp, time);
          return {
            time: resolved?.localTime ?? 0,
            animation: resolved?.animation ?? anim,
          };
        },
      };
    }
    return {
      duration: anim.duration,
      fps: anim.fps,
      resolve: (time: number) => ({ time, animation: anim }),
    };
  };

  const exportPngSequence = async () => {
    setBusy(true);
    setStatus("Экспорт PNG…");
    try {
      const src = exportSource();
      const canvas = document.createElement("canvas");
      const frames = Math.max(1, Math.round((src.duration / 1000) * src.fps));
      for (let i = 0; i < frames; i++) {
        const globalTime = (i / frames) * src.duration;
        const { time, animation } = src.resolve(globalTime);
        drawExportFrame(canvas, state.project, time, animation);
        const url = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = url;
        a.download = `${state.project.name}_${String(i).padStart(4, "0")}.png`;
        a.click();
        await wait(40);
      }
      setStatus(`Готово: ${frames} кадров`);
    } finally {
      setBusy(false);
    }
  };

  const exportWebm = async () => {
    setBusy(true);
    setStatus("Запись WebM…");
    try {
      const src = exportSource();
      const canvas = document.createElement("canvas");
      const first = src.resolve(0);
      drawExportFrame(canvas, state.project, first.time, first.animation);
      const stream = canvas.captureStream(src.fps);
      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm",
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      });
      recorder.start();
      const frames = Math.max(1, Math.round((src.duration / 1000) * src.fps));
      const frameMs = 1000 / src.fps;
      for (let i = 0; i < frames; i++) {
        const globalTime = (i / frames) * src.duration;
        const { time, animation } = src.resolve(globalTime);
        drawExportFrame(canvas, state.project, time, animation);
        await wait(frameMs);
      }
      recorder.stop();
      const blob = await done;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${state.project.name}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(
        state.playMode === "composition"
          ? "WebM мультика сохранён"
          : "WebM сохранён",
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Ошибка экспорта");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="export-bar">
      <button className="chip" disabled={busy} onClick={exportPngSequence}>
        <Image size={14} /> PNG кадры
      </button>
      <button className="chip" disabled={busy} onClick={exportWebm}>
        <Film size={14} /> WebM
      </button>
      {status && <span className="muted tiny">{status}</span>}
    </div>
  );
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
