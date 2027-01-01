import type { Project } from "../../types";
import {
  type ExportSource,
  renderFrameCanvases,
} from "./frames";
import {
  buildZip,
  canvasToPngBytes,
  textToBytes,
  type ZipEntry,
} from "./zip";

export type AtlasFrame = {
  frame: { x: number; y: number; w: number; h: number };
  rotated: false;
  trimmed: false;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  duration?: number;
};

/** TexturePacker-like JSON hash + Phaser-friendly meta. */
export type AtlasJson = {
  frames: Record<string, AtlasFrame>;
  animations?: Record<string, string[]>;
  meta: {
    app: string;
    version: string;
    image: string;
    format: string;
    size: { w: number; h: number };
    scale: string;
    frameTags?: { name: string; from: number; to: number; direction: string }[];
    frameRate?: number;
  };
};

export async function exportSpritesheetZip(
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

  const count = canvases.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));
  const sheet = document.createElement("canvas");
  sheet.width = cols * width;
  sheet.height = rows * height;
  const ctx = sheet.getContext("2d")!;
  ctx.clearRect(0, 0, sheet.width, sheet.height);

  const frames: Record<string, AtlasFrame> = {};
  const names: string[] = [];
  const frameMs = Math.round(1000 / source.fps);

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * width;
    const y = row * height;
    ctx.drawImage(canvases[i], x, y);
    const name = `frame_${String(i).padStart(4, "0")}`;
    names.push(name);
    frames[name] = {
      frame: { x, y, w: width, h: height },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: width, h: height },
      sourceSize: { w: width, h: height },
      duration: frameMs,
    };
    opts?.onProgress?.(0.7 + (0.2 * (i + 1)) / count);
  }

  const imageName = `${baseName}_sheet.png`;
  const atlas: AtlasJson = {
    frames,
    animations: {
      [baseName]: names,
    },
    meta: {
      app: "BoneToon",
      version: "1.0",
      image: imageName,
      format: "RGBA8888",
      size: { w: sheet.width, h: sheet.height },
      scale: "1",
      frameTags: [
        {
          name: baseName,
          from: 0,
          to: count - 1,
          direction: "forward",
        },
      ],
      frameRate: source.fps,
    },
  };

  const png = await canvasToPngBytes(sheet);
  opts?.onProgress?.(0.95);

  return buildZip([
    { name: imageName, data: png },
    {
      name: `${baseName}_atlas.json`,
      data: textToBytes(JSON.stringify(atlas, null, 2)),
    },
    {
      name: `${baseName}_sheet.json`,
      data: textToBytes(
        JSON.stringify(
          {
            image: imageName,
            frameWidth: width,
            frameHeight: height,
            columns: cols,
            rows,
            frameCount: count,
            fps: source.fps,
            durationMs: source.duration,
            frames: names,
          },
          null,
          2,
        ),
      ),
    },
  ]);
}

/** Pack project image assets into atlas files (not baked animation frames). */
export async function buildImageAtlasEntries(
  project: Project,
  baseName: string,
  folder = "",
): Promise<ZipEntry[]> {
  const images = project.images;
  if (!images.length) {
    throw new Error("В проекте нет изображений для атласа");
  }

  const loaded = await Promise.all(
    images.map(
      (img) =>
        new Promise<{ id: string; name: string; el: HTMLImageElement }>(
          (resolve, reject) => {
            const el = new Image();
            el.onload = () =>
              resolve({ id: img.id, name: img.name || img.id, el });
            el.onerror = () => reject(new Error(`Не загрузилось: ${img.name}`));
            el.src = img.dataUrl;
          },
        ),
    ),
  );

  // Shelf pack
  const pad = 2;
  const sorted = [...loaded].sort(
    (a, b) => b.el.naturalHeight - a.el.naturalHeight,
  );
  const maxW = Math.max(
    256,
    ...sorted.map((s) => s.el.naturalWidth + pad * 2),
  );
  let x = pad;
  let y = pad;
  let rowH = 0;
  let sheetW = maxW;
  let sheetH = pad;
  const placed: {
    id: string;
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    el: HTMLImageElement;
  }[] = [];

  for (const item of sorted) {
    const w = item.el.naturalWidth;
    const h = item.el.naturalHeight;
    if (x + w + pad > sheetW) {
      x = pad;
      y += rowH + pad;
      rowH = 0;
    }
    placed.push({
      id: item.id,
      name: item.name,
      x,
      y,
      w,
      h,
      el: item.el,
    });
    x += w + pad;
    rowH = Math.max(rowH, h);
    sheetH = Math.max(sheetH, y + h + pad);
  }

  const sheet = document.createElement("canvas");
  sheet.width = sheetW;
  sheet.height = sheetH;
  const ctx = sheet.getContext("2d")!;
  ctx.clearRect(0, 0, sheetW, sheetH);

  const frames: Record<string, AtlasFrame> = {};
  for (const p of placed) {
    ctx.drawImage(p.el, p.x, p.y);
    frames[p.name] = {
      frame: { x: p.x, y: p.y, w: p.w, h: p.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: p.w, h: p.h },
      sourceSize: { w: p.w, h: p.h },
    };
  }

  const prefix = folder ? `${folder.replace(/\/$/, "")}/` : "";
  const imageName = `${baseName}_images.png`;
  const atlas: AtlasJson = {
    frames,
    meta: {
      app: "BoneToon",
      version: "1.0",
      image: imageName,
      format: "RGBA8888",
      size: { w: sheetW, h: sheetH },
      scale: "1",
    },
  };

  const idMap = Object.fromEntries(placed.map((p) => [p.id, p.name]));

  return [
    { name: `${prefix}${imageName}`, data: await canvasToPngBytes(sheet) },
    {
      name: `${prefix}${baseName}_images_atlas.json`,
      data: textToBytes(JSON.stringify(atlas, null, 2)),
    },
    {
      name: `${prefix}${baseName}_image_ids.json`,
      data: textToBytes(JSON.stringify(idMap, null, 2)),
    },
  ];
}

export async function exportImageAtlasZip(
  project: Project,
  baseName: string,
): Promise<Blob> {
  return buildZip(await buildImageAtlasEntries(project, baseName));
}
