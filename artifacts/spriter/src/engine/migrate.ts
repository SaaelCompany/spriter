import { defaultCamera } from "./camera";
import { uid } from "./math";
import type { Animation, Composition, Layer, Project } from "../types";

type LegacyProject = {
  version?: number;
  bones?: Array<Record<string, unknown>>;
  sprites?: Array<Record<string, unknown>>;
  animations?: Array<Partial<Animation> & { id?: string }>;
  activeAnimationId?: string;
  name?: string;
  camera?: Partial<Project["camera"]>;
  images?: Project["images"];
  audioAssets?: Project["audioAssets"];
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

function normalizeAnimation(a: Partial<Animation> & { id?: string }): Animation {
  return {
    id: a.id ?? uid("anim"),
    name: a.name ?? "Анимация",
    duration: a.duration ?? 2000,
    fps: a.fps ?? 24,
    loop: a.loop !== false,
    boneTracks: a.boneTracks ?? {},
    spriteTracks: a.spriteTracks ?? {},
    cameraTrack: a.cameraTrack ?? [],
    audioClips: a.audioClips ?? [],
    events: a.events ?? [],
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

  const animations = (data.animations?.length
    ? data.animations.map(normalizeAnimation)
    : [
        normalizeAnimation({
          id: uid("anim"),
          name: "Анимация 1",
          duration: 2000,
          fps: 24,
          loop: true,
        }),
      ]);

  const compositions: Composition[] = (data.compositions?.length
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
          audioClips: [],
        },
      ]
  ).map((c) => ({
    ...c,
    audioClips: c.audioClips ?? [],
  }));

  const baseCam = defaultCamera();
  const camera = {
    ...baseCam,
    ...(data.camera ?? {}),
    trackTarget: data.camera?.trackTarget ?? null,
    trackSmoothing: data.camera?.trackSmoothing ?? baseCam.trackSmoothing,
    trackOffsetX: data.camera?.trackOffsetX ?? 0,
    trackOffsetY: data.camera?.trackOffsetY ?? 0,
    aspect: data.camera?.aspect ?? baseCam.aspect,
    x: data.camera?.x ?? baseCam.x,
    y: data.camera?.y ?? baseCam.y,
    rotation: data.camera?.rotation ?? 0,
    zoom: data.camera?.zoom ?? 1,
    width: data.camera?.width ?? baseCam.width,
    height: data.camera?.height ?? baseCam.height,
  };

  return {
    version: 2,
    name: data.name ?? "Проект",
    layers,
    activeLayerId: data.activeLayerId ?? contentId,
    bones,
    sprites,
    images: data.images ?? [],
    audioAssets: data.audioAssets ?? [],
    animations,
    activeAnimationId: data.activeAnimationId ?? animations[0].id,
    compositions,
    activeCompositionId: data.activeCompositionId ?? compositions[0].id,
    camera,
  };
}
