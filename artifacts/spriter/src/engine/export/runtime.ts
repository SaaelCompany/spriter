import type {
  Animation,
  Bone,
  Project,
  SpriteSlot,
  TimelineEvent,
} from "../../types";
import { buildImageAtlasEntries } from "./sheet";
import { buildZip, textToBytes } from "./zip";

/**
 * BoneToon Runtime — spine-like JSON for game engines.
 * Not binary-compatible with Spine; designed for a thin custom player.
 */
export type BoneToonRuntime = {
  format: "bonetoon-runtime";
  version: 1;
  name: string;
  skeleton: {
    width: number;
    height: number;
    bones: Array<{
      id: string;
      name: string;
      parent: string | null;
      length: number;
      color: string;
      x: number;
      y: number;
      rotation: number;
      scaleX: number;
      scaleY: number;
    }>;
    slots: Array<{
      id: string;
      name: string;
      bone: string | null;
      attachment: string | null;
      zIndex: number;
      width: number;
      height: number;
      pivotX: number;
      pivotY: number;
      x: number;
      y: number;
      rotation: number;
      scaleX: number;
      scaleY: number;
      fill: string;
      visible: boolean;
    }>;
  };
  attachments: Record<
    string,
    {
      name: string;
      imageId: string | null;
      width: number;
      height: number;
      fill: string;
    }
  >;
  animations: Record<
    string,
    {
      duration: number;
      fps: number;
      loop: boolean;
      bones: Record<
        string,
        Array<{
          time: number;
          x: number;
          y: number;
          rotation: number;
          scaleX: number;
          scaleY: number;
          curve: string;
        }>
      >;
      slots: Record<
        string,
        Array<{
          time: number;
          x: number;
          y: number;
          rotation: number;
          scaleX: number;
          scaleY: number;
          visible: boolean;
          curve: string;
        }>
      >;
      events: Array<{
        time: number;
        name: string;
        kind: TimelineEvent["kind"];
        mouthShape?: string;
        payload?: string;
      }>;
    }
  >;
  compositions: Array<{
    id: string;
    name: string;
    loop: boolean;
    clips: Array<{ animation: string }>;
  }>;
};

function boneEntry(b: Bone) {
  return {
    id: b.id,
    name: b.name,
    parent: b.parentId,
    length: b.length,
    color: b.color,
    x: b.rest.x,
    y: b.rest.y,
    rotation: b.rest.rotation,
    scaleX: b.rest.scaleX,
    scaleY: b.rest.scaleY,
  };
}

function slotEntry(s: SpriteSlot) {
  return {
    id: s.id,
    name: s.name,
    bone: s.boneId,
    attachment: s.imageId ?? s.name,
    zIndex: s.zIndex,
    width: s.width,
    height: s.height,
    pivotX: s.pivotX,
    pivotY: s.pivotY,
    x: s.local.x,
    y: s.local.y,
    rotation: s.local.rotation,
    scaleX: s.local.scaleX,
    scaleY: s.local.scaleY,
    fill: s.fill,
    visible: s.visible,
  };
}

function animEntry(a: Animation) {
  return {
    duration: a.duration,
    fps: a.fps,
    loop: a.loop,
    bones: Object.fromEntries(
      Object.entries(a.boneTracks).map(([id, keys]) => [
        id,
        keys.map((k) => ({
          time: k.time,
          x: k.x,
          y: k.y,
          rotation: k.rotation,
          scaleX: k.scaleX,
          scaleY: k.scaleY,
          curve: k.curve,
        })),
      ]),
    ),
    slots: Object.fromEntries(
      Object.entries(a.spriteTracks).map(([id, keys]) => [
        id,
        keys.map((k) => ({
          time: k.time,
          x: k.x,
          y: k.y,
          rotation: k.rotation,
          scaleX: k.scaleX,
          scaleY: k.scaleY,
          visible: k.visible,
          curve: k.curve,
        })),
      ]),
    ),
    events: (a.events ?? []).map((e) => ({
      time: e.time,
      name: e.name,
      kind: e.kind,
      mouthShape: e.mouthShape,
      payload: e.payload,
    })),
  };
}

export function buildRuntimeJson(project: Project): BoneToonRuntime {
  const attachments: BoneToonRuntime["attachments"] = {};
  for (const s of project.sprites) {
    attachments[s.id] = {
      name: s.name,
      imageId: s.imageId,
      width: s.width,
      height: s.height,
      fill: s.fill,
    };
  }

  return {
    format: "bonetoon-runtime",
    version: 1,
    name: project.name,
    skeleton: {
      width: project.camera.width,
      height: project.camera.height,
      bones: project.bones.map(boneEntry),
      slots: project.sprites.map(slotEntry),
    },
    attachments,
    animations: Object.fromEntries(
      project.animations.map((a) => [a.name, animEntry(a)]),
    ),
    compositions: project.compositions.map((c) => ({
      id: c.id,
      name: c.name,
      loop: c.loop,
      clips: c.clips.map((clip) => ({
        animation:
          project.animations.find((a) => a.id === clip.animationId)?.name ??
          clip.animationId,
      })),
    })),
  };
}

export async function exportRuntimeZip(
  project: Project,
  baseName: string,
): Promise<Blob> {
  const runtime = buildRuntimeJson(project);
  const readme = `BoneToon Runtime v1
====================
skeleton.json  — bones, slots, animations, events (spine-like, not Spine binary)
atlas/         — image atlas when project has imported sprites

Player tips:
- Sample bone tracks with the same curves as the editor (linear, easeIn/Out, instant).
- Slot local transforms are relative to the bound bone.
- Events.kind = lipsync | marker | custom — fire at event.time (ms).
`;

  const entries = [
    {
      name: `${baseName}/skeleton.json`,
      data: textToBytes(JSON.stringify(runtime, null, 2)),
    },
    {
      name: `${baseName}/README.txt`,
      data: textToBytes(readme),
    },
  ];

  if (project.images.length) {
    const atlas = await buildImageAtlasEntries(
      project,
      baseName,
      `${baseName}/atlas`,
    );
    entries.push(...atlas);
  }

  return buildZip(entries);
}

export function exportRuntimeJsonOnly(project: Project): Blob {
  const runtime = buildRuntimeJson(project);
  return new Blob([JSON.stringify(runtime, null, 2)], {
    type: "application/json",
  });
}
