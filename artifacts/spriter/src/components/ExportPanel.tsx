import { Film, Image } from "lucide-react";
import { useState } from "react";
import { drawExportFrame } from "../engine/render";
import { useActiveAnimation, useStore } from "../store";

export function ExportPanel() {
  const { state } = useStore();
  const anim = useActiveAnimation();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const exportPngSequence = async () => {
    setBusy(true);
    setStatus("Экспорт PNG…");
    try {
      const canvas = document.createElement("canvas");
      const frames = Math.max(1, Math.round((anim.duration / 1000) * anim.fps));
      for (let i = 0; i < frames; i++) {
        const time = (i / frames) * anim.duration;
        drawExportFrame(canvas, state.project, time);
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
      const canvas = document.createElement("canvas");
      drawExportFrame(canvas, state.project, 0);
      const stream = canvas.captureStream(anim.fps);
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
      const frames = Math.max(1, Math.round((anim.duration / 1000) * anim.fps));
      const frameMs = 1000 / anim.fps;
      for (let i = 0; i < frames; i++) {
        drawExportFrame(canvas, state.project, (i / frames) * anim.duration);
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
      setStatus("WebM сохранён");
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
