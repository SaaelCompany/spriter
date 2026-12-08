import { uid } from "./math";
import type { Animation, Composition, Layer, Project } from "../types";

type LegacyProject = {
  version?: number;
  bones?: Array<Record<string, unknown>>;
  sprites?: Array<Record<string, unknown>>;
  animations?: Animation[];
  activeAnimationId?: string;
  name?: string;
  camera?: Project["camera"];
  images?: Project["images"];
  layers?: Layer[];
  activeLayerId?: string;
  compositions?: Composition[];
  activeCompositionId?: string;
};

export function defaultLayers(): { layers: Layer[]; bgId: string; charId: string } {
  const bgId = uid("layer");
  const charId = uid("layer");
  return {
    bgId,
    charId,
    layers: [
      {
        id: bgId,
        name: "Фон",
        order: 0,
        visible: true,
        locked: false,
        opacity: 1,
        kind: "background",
      },
      {
        id: charId,
        name: "Персонаж 1",
        order: 1,
        visible: true,
        locked: false,
        opacity: 1,
        kind: "content",
      },
    ],
  };
}

export function migrateProject(raw: unknown): Project {
  const data = raw as LegacyProject;
  const { layers, bgId, charId } = data.layers?.length
    ? {
        layers: data.layers as Layer[],
        bgId:
          (data.layers as Layer[]).find((l) => l.kind === "background")?.id ??
          (data.layers as Layer[])[0].id,
        charId:
          (data.layers as Layer[]).find((l) => l.kind === "content")?.id ??
          (data.layers as Layer[])[0].id,
      }
    : defaultLayers();

  const contentId =
    layers.find((l) => l.kind === "content")?.id ?? charId;

  const bones = (data.bones ?? []).map((b) => ({
    id: String(b.id),
    name: String(b.name ?? "Кость"),
    parentId: (b.parentId as string | null) ?? null,
    layerId: String(b.layerId ?? contentId),
    length: Number(b.length ?? 40),
    color: String(b.color ?? "#d4a574"),
    rest: b.rest as Project["bones"][0]["rest"],
  }));

  const sprites = (data.sprites ?? []).map((s, i) => ({
    id: String(s.id),
    name: String(s.name ?? "Спрайт"),
    boneId: (s.boneId as string | null) ?? null,
    layerId: String(s.layerId ?? (s.boneId ? contentId : bgId)),
    imageId: (s.imageId as string | null) ?? null,
    fill: String(s.fill ?? "#7eb8a4"),
    width: Number(s.width ?? 48),
    height: Number(s.height ?? 48),
    pivotX: Number(s.pivotX ?? 0.5),
    pivotY: Number(s.pivotY ?? 0.5),
    local: s.local as Project["sprites"][0]["local"],
    zIndex: Number(s.zIndex ?? i),
    visible: s.visible !== false,
  }));

  const animations = data.animations?.length
    ? data.animations
    : [
        {
          id: uid("anim"),
          name: "Анимация 1",
          duration: 2000,
          fps: 24,
          loop: true,
          boneTracks: {},
          spriteTracks: {},
        },
      ];

  const compositions: Composition[] = data.compositions?.length
    ? data.compositions
    : [
        {
          id: uid("comp"),
          name: "Мультик 1",
          clips: animations.slice(0, Math.min(2, animations.length)).map((a) => ({
            id: uid("clip"),
            animationId: a.id,
          })),
          loop: true,
        },
      ];

  return {
    version: 2,
    name: data.name ?? "Проект",
    layers,
    activeLayerId: data.activeLayerId ?? contentId,
    bones,
    sprites,
    images: data.images ?? [],
    animations,
    activeAnimationId: data.activeAnimationId ?? animations[0].id,
    compositions,
    activeCompositionId: data.activeCompositionId ?? compositions[0].id,
    camera: data.camera ?? { width: 640, height: 480 },
  };
}
