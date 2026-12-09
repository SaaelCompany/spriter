import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { recordWebmWithAudio } from "../engine/audio";
import {
  compositionDuration,
  getActiveComposition,
  resolveCompositionTime,
} from "../engine/composition";
import { exportGif } from "../engine/export/gif";
import { canExportMp4, exportMp4 } from "../engine/export/mp4";
import { exportPngZip } from "../engine/export/pngZip";
import {
  exportRuntimeJsonOnly,
  exportRuntimeZip,
} from "../engine/export/runtime";
import {
  exportImageAtlasZip,
  exportSpritesheetZip,
} from "../engine/export/sheet";
import { downloadBlob } from "../engine/export/zip";
import { drawExportFrame } from "../engine/render";
import { useActiveAnimation, useStore } from "../store";
import type { Animation, Project } from "../types";

type FormatId =
  | "png-zip"
  | "gif"
  | "sheet"
  | "atlas"
  | "runtime-zip"
  | "runtime-json"
  | "mp4"
  | "webm"
  | "webm-audio";

const FORMATS: { id: FormatId; label: string; hint: string }[] = [
  {
    id: "png-zip",
    label: "PNG ZIP",
    hint: "Все кадры одним архивом + sequence.json",
  },
  {
    id: "gif",
    label: "GIF",
    hint: "Анимированный GIF (до 480px по стороне)",
  },
  {
    id: "sheet",
    label: "Спрайт-лист",
    hint: "Sheet PNG + atlas JSON (Phaser/TexturePacker)",
  },
  {
    id: "atlas",
    label: "Атлас картинок",
    hint: "Упаковка импортированных спрайтов",
  },
  {
    id: "runtime-zip",
    label: "Runtime ZIP",
    hint: "skeleton.json (spine-like) + atlas",
  },
  {
    id: "runtime-json",
    label: "Runtime JSON",
    hint: "Только skeleton и анимации",
  },
  {
    id: "mp4",
    label: "MP4 H.264",
    hint: "WebCodecs → MP4 (Chrome/Edge)",
  },
  {
    id: "webm",
    label: "WebM",
    hint: "Запасной видеоформат браузера",
  },
  {
    id: "webm-audio",
    label: "WebM + звук",
    hint: "Видео со сведённым аудио",
  },
];

type Source = {
  duration: number;
  fps: number;
  resolve: (time: number) => { time: number; animation: Animation };
};

export function ExportPanel() {
  const { state } = useStore();
  const anim = useActiveAnimation();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [format, setFormat] = useState<FormatId>("png-zip");
  const mp4Ok = useMemo(() => canExportMp4(), []);

  const baseName = (state.project.name || "bonetoon").replace(
    /[^\wа-яА-ЯёЁ\-]+/gi,
    "_",
  );

  const exportSource = (): Source => {
    if (state.playMode === "composition") {
      const comp = getActiveComposition(state.project);
      const duration = compositionDuration(state.project, comp);
      return {
        duration,
        fps: anim.fps,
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

  const runExport = async () => {
    setBusy(true);
    setStatus("Экспорт…");
    try {
      const src = exportSource();
      const onProgress = (r: number) =>
        setStatus(`Экспорт… ${Math.round(r * 100)}%`);

      switch (format) {
        case "png-zip": {
          const blob = await exportPngZip(state.project, src, baseName, {
            onProgress,
          });
          downloadBlob(blob, `${baseName}_frames.zip`);
          setStatus("PNG ZIP сохранён");
          break;
        }
        case "gif": {
          const blob = await exportGif(state.project, src, { onProgress });
          downloadBlob(blob, `${baseName}.gif`);
          setStatus("GIF сохранён");
          break;
        }
        case "sheet": {
          const blob = await exportSpritesheetZip(
            state.project,
            src,
            baseName,
            { onProgress },
          );
          downloadBlob(blob, `${baseName}_sheet.zip`);
          setStatus("Спрайт-лист + атлас сохранены");
          break;
        }
        case "atlas": {
          const blob = await exportImageAtlasZip(state.project, baseName);
          downloadBlob(blob, `${baseName}_atlas.zip`);
          setStatus("Атлас картинок сохранён");
          break;
        }
        case "runtime-zip": {
          const blob = await exportRuntimeZip(state.project, baseName);
          downloadBlob(blob, `${baseName}_runtime.zip`);
          setStatus("Runtime ZIP сохранён");
          break;
        }
        case "runtime-json": {
          const blob = exportRuntimeJsonOnly(state.project);
          downloadBlob(blob, `${baseName}.runtime.json`);
          setStatus("Runtime JSON сохранён");
          break;
        }
        case "mp4": {
          if (!mp4Ok) {
            throw new Error(
              "MP4 недоступен: нужен браузер с WebCodecs (Chrome/Edge)",
            );
          }
          const blob = await exportMp4(state.project, src, { onProgress });
          downloadBlob(blob, `${baseName}.mp4`);
          setStatus("MP4 H.264 сохранён");
          break;
        }
        case "webm": {
          const blob = await recordWebmSilent(
            state.project,
            src,
            onProgress,
          );
          downloadBlob(blob, `${baseName}.webm`);
          setStatus("WebM сохранён");
          break;
        }
        case "webm-audio": {
          setStatus("Запись WebM + звук…");
          const canvas = document.createElement("canvas");
          const blob = await recordWebmWithAudio({
            project: state.project,
            playMode: state.playMode,
            animation: anim,
            durationMs: src.duration,
            fps: src.fps,
            canvas,
            drawFrame: (globalTimeMs) => {
              const { time, animation } = src.resolve(globalTimeMs);
              drawExportFrame(canvas, state.project, time, animation);
            },
            onProgress: (r) =>
              setStatus(`Запись WebM + звук… ${Math.round(r * 100)}%`),
          });
          downloadBlob(blob, `${baseName}_audio.webm`);
          setStatus("WebM + звук сохранён");
          break;
        }
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Ошибка экспорта");
    } finally {
      setBusy(false);
    }
  };

  const meta = FORMATS.find((f) => f.id === format)!;

  return (
    <div className="export-bar">
      <span className="export-label">Экспорт</span>
      <select
        className="export-select"
        value={format}
        disabled={busy}
        onChange={(e) => {
          setFormat(e.target.value as FormatId);
          setStatus("");
        }}
        title={meta.hint}
      >
        {FORMATS.map((f) => (
          <option key={f.id} value={f.id} disabled={f.id === "mp4" && !mp4Ok}>
            {f.label}
            {f.id === "mp4" && !mp4Ok ? " (нет WebCodecs)" : ""}
          </option>
        ))}
      </select>
      <button
        className="chip primary-export"
        disabled={busy}
        onClick={() => void runExport()}
        title={meta.hint}
      >
        <Download size={14} /> {busy ? "…" : "Скачать"}
      </button>
      <span className="muted tiny export-hint">{status || meta.hint}</span>
    </div>
  );
}

async function recordWebmSilent(
  project: Project,
  src: Source,
  onProgress?: (r: number) => void,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const first = src.resolve(0);
  drawExportFrame(canvas, project, first.time, first.animation);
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
    drawExportFrame(canvas, project, time, animation);
    onProgress?.((i + 1) / frames);
    await wait(frameMs);
  }
  recorder.stop();
  return done;
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
