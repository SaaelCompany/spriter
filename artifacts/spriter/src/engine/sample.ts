import type { Animation, Bone, BoneKeyframe, Project, SpriteSlot } from "../types";
import { createDemoSpeechAsset } from "./audio";
import { defaultCamera } from "./camera";
import { defaultLayers } from "./migrate";
import { uid } from "./math";

const C = {
  bone: "#e8a06a",
  torso: "#f4a261",
  head: "#ffe0b8",
  arm: "#e76f51",
  leg: "#2a9d8f",
  shoe: "#264653",
  eye: "#1f2a24",
  mouth: "#c45c4a",
  sky: "#7eb8da",
  ground: "#6b8f71",
};

function bone(
  name: string,
  parentId: string | null,
  layerId: string,
  length: number,
  rest: Bone["rest"],
  color = C.bone,
): Bone {
  return { id: uid("bone"), name, parentId, layerId, length, color, rest };
}

function sprite(
  name: string,
  boneId: string | null,
  layerId: string,
  fill: string,
  width: number,
  height: number,
  local: SpriteSlot["local"],
  zIndex: number,
  pivotX = 0.5,
  pivotY = 0.5,
): SpriteSlot {
  return {
    id: uid("spr"),
    name,
    boneId,
    layerId,
    imageId: null,
    fill,
    width,
    height,
    pivotX,
    pivotY,
    local,
    zIndex,
    visible: true,
  };
}

function key(
  time: number,
  rotation: number,
  extras: Partial<BoneKeyframe> = {},
): BoneKeyframe {
  return {
    time,
    x: extras.x ?? 0,
    y: extras.y ?? 0,
    rotation,
    scaleX: 1,
    scaleY: 1,
    curve: "easeInOut",
    ...extras,
  };
}

/**
 * Standing biped. Root points up (rot -90). Child local x places origin at parent tip.
 * Legs use ~180° local (down). Arms use ~±90° from torso.
 */
export function createSampleProject(): Project {
  const { layers, bgId, charId } = defaultLayers();
  const L = charId;

  const root = bone("Корень", null, L, 8, {
    x: 0,
    y: 40,
    rotation: -90,
    scaleX: 1,
    scaleY: 1,
  });

  const hips = bone("Таз", root.id, L, 14, {
    x: 8,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.leg);

  const torso = bone("Торс", hips.id, L, 70, {
    x: 14,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.torso);

  const neck = bone("Шея", torso.id, L, 14, {
    x: 70,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.head);

  const head = bone("Голова", neck.id, L, 34, {
    x: 14,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.head);

  const lShoulder = bone("Л.плечо", torso.id, L, 36, {
    x: 58,
    y: -2,
    rotation: 105,
    scaleX: 1,
    scaleY: 1,
  }, C.arm);
  const lArm = bone("Л.рука", lShoulder.id, L, 32, {
    x: 36,
    y: 0,
    rotation: 15,
    scaleX: 1,
    scaleY: 1,
  }, C.arm);
  const lHand = bone("Л.кисть", lArm.id, L, 14, {
    x: 32,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.head);

  const rShoulder = bone("П.плечо", torso.id, L, 36, {
    x: 58,
    y: 2,
    rotation: -105,
    scaleX: 1,
    scaleY: 1,
  }, C.arm);
  const rArm = bone("П.рука", rShoulder.id, L, 32, {
    x: 36,
    y: 0,
    rotation: -15,
    scaleX: 1,
    scaleY: 1,
  }, C.arm);
  const rHand = bone("П.кисть", rArm.id, L, 14, {
    x: 32,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  }, C.head);

  const lThigh = bone("Л.бедро", hips.id, L, 48, {
    x: 6,
    y: -10,
    rotation: 160,
    scaleX: 1,
    scaleY: 1,
  }, C.leg);
  const lShin = bone("Л.голень", lThigh.id, L, 44, {
    x: 48,
    y: 0,
    rotation: 20,
    scaleX: 1,
    scaleY: 1,
  }, C.leg);
  const lFoot = bone("Л.стопа", lShin.id, L, 24, {
    x: 44,
    y: 0,
    rotation: 70,
    scaleX: 1,
    scaleY: 1,
  }, C.shoe);

  const rThigh = bone("П.бедро", hips.id, L, 48, {
    x: 6,
    y: 10,
    rotation: 200,
    scaleX: 1,
    scaleY: 1,
  }, C.leg);
  const rShin = bone("П.голень", rThigh.id, L, 44, {
    x: 48,
    y: 0,
    rotation: -20,
    scaleX: 1,
    scaleY: 1,
  }, C.leg);
  const rFoot = bone("П.стопа", rShin.id, L, 24, {
    x: 44,
    y: 0,
    rotation: -70,
    scaleX: 1,
    scaleY: 1,
  }, C.shoe);

  const bones = [
    root, hips, torso, neck, head,
    lShoulder, lArm, lHand,
    rShoulder, rArm, rHand,
    lThigh, lShin, lFoot,
    rThigh, rShin, rFoot,
  ];

  let mouthSpr!: SpriteSlot;
  const sprites: SpriteSlot[] = [
    sprite("Небо", null, bgId, C.sky, 640, 360, { x: 0, y: -60, rotation: 0, scaleX: 1, scaleY: 1 }, -2),
    sprite("Земля", null, bgId, C.ground, 640, 160, { x: 0, y: 180, rotation: 0, scaleX: 1, scaleY: 1 }, -1),
    sprite("Таз", hips.id, L, C.leg, 36, 22, { x: 4, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 2),
    sprite("Тело", torso.id, L, C.torso, 46, 72, { x: 36, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 3),
    sprite("Голова", head.id, L, C.head, 54, 54, { x: 12, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 8, 0.5, 0.55),
    sprite("Глаз Л", head.id, L, C.eye, 7, 9, { x: 20, y: -11, rotation: 0, scaleX: 1, scaleY: 1 }, 9),
    sprite("Глаз П", head.id, L, C.eye, 7, 9, { x: 20, y: 11, rotation: 0, scaleX: 1, scaleY: 1 }, 9),
    (mouthSpr = sprite("Рот", head.id, L, C.mouth, 14, 5, { x: 4, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 9)),
    sprite("Л.плечо", lShoulder.id, L, C.arm, 34, 16, { x: 18, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 5),
    sprite("Л.рука", lArm.id, L, C.arm, 30, 14, { x: 16, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 5),
    sprite("Л.кисть", lHand.id, L, C.head, 16, 16, { x: 7, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 6),
    sprite("П.плечо", rShoulder.id, L, C.arm, 34, 16, { x: 18, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 1),
    sprite("П.рука", rArm.id, L, C.arm, 30, 14, { x: 16, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 1),
    sprite("П.кисть", rHand.id, L, C.head, 16, 16, { x: 7, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 1),
    sprite("Л.бедро", lThigh.id, L, C.leg, 22, 46, { x: 24, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 2),
    sprite("Л.голень", lShin.id, L, C.leg, 18, 42, { x: 22, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 2),
    sprite("Л.нога", lFoot.id, L, C.shoe, 28, 12, { x: 12, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 3),
    sprite("П.бедро", rThigh.id, L, C.leg, 22, 46, { x: 24, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 0),
    sprite("П.голень", rShin.id, L, C.leg, 18, 42, { x: 22, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 0),
    sprite("П.нога", rFoot.id, L, C.shoe, 28, 12, { x: 12, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, 0),
  ];

  const walkId = uid("anim");
  const waveId = uid("anim");
  const idleId = uid("anim");

  const walk: Animation = {
    id: walkId,
    name: "Ходьба",
    duration: 1000,
    fps: 30,
    loop: true,
    boneTracks: {
      [root.id]: [
        key(0, -90, { x: 0, y: 40 }),
        key(250, -90, { x: 0, y: 32 }),
        key(500, -90, { x: 0, y: 40 }),
        key(750, -90, { x: 0, y: 32 }),
        key(1000, -90, { x: 0, y: 40 }),
      ],
      [torso.id]: [
        key(0, 4, { x: 14 }),
        key(500, -4, { x: 14 }),
        key(1000, 4, { x: 14 }),
      ],
      [head.id]: [
        key(0, -6, { x: 14 }),
        key(500, 6, { x: 14 }),
        key(1000, -6, { x: 14 }),
      ],
      [lShoulder.id]: [
        key(0, 125, { x: 58, y: -2 }),
        key(500, 85, { x: 58, y: -2 }),
        key(1000, 125, { x: 58, y: -2 }),
      ],
      [rShoulder.id]: [
        key(0, -85, { x: 58, y: 2 }),
        key(500, -125, { x: 58, y: 2 }),
        key(1000, -85, { x: 58, y: 2 }),
      ],
      [lArm.id]: [
        key(0, 25, { x: 36 }),
        key(500, 5, { x: 36 }),
        key(1000, 25, { x: 36 }),
      ],
      [rArm.id]: [
        key(0, -5, { x: 36 }),
        key(500, -25, { x: 36 }),
        key(1000, -5, { x: 36 }),
      ],
      [lThigh.id]: [
        key(0, 140, { x: 6, y: -10 }),
        key(500, 200, { x: 6, y: -10 }),
        key(1000, 140, { x: 6, y: -10 }),
      ],
      [rThigh.id]: [
        key(0, 220, { x: 6, y: 10 }),
        key(500, 160, { x: 6, y: 10 }),
        key(1000, 220, { x: 6, y: 10 }),
      ],
      [lShin.id]: [
        key(0, 10, { x: 48 }),
        key(250, 35, { x: 48 }),
        key(500, 15, { x: 48 }),
        key(750, 40, { x: 48 }),
        key(1000, 10, { x: 48 }),
      ],
      [rShin.id]: [
        key(0, -15, { x: 48 }),
        key(250, -40, { x: 48 }),
        key(500, -10, { x: 48 }),
        key(750, -35, { x: 48 }),
        key(1000, -15, { x: 48 }),
      ],
      [lFoot.id]: [
        key(0, 60, { x: 44 }),
        key(500, 85, { x: 44 }),
        key(1000, 60, { x: 44 }),
      ],
      [rFoot.id]: [
        key(0, -85, { x: 44 }),
        key(500, -60, { x: 44 }),
        key(1000, -85, { x: 44 }),
      ],
    },
    spriteTracks: {},
    cameraTrack: [
      { time: 0, x: 0, y: 40, rotation: 0, zoom: 1, curve: "easeInOut" },
      { time: 500, x: 12, y: 28, rotation: -3, zoom: 1.08, curve: "easeInOut" },
      { time: 1000, x: 0, y: 40, rotation: 0, zoom: 1, curve: "easeInOut" },
    ],
    audioClips: [],
    events: [],
  };

  const speech = createDemoSpeechAsset();
  const wave: Animation = {
    id: waveId,
    name: "Привет",
    duration: 1200,
    fps: 30,
    loop: true,
    boneTracks: {
      [rShoulder.id]: [
        key(0, -105, { x: 58, y: 2 }),
        key(300, -160, { x: 58, y: 2 }),
        key(600, -120, { x: 58, y: 2 }),
        key(900, -160, { x: 58, y: 2 }),
        key(1200, -105, { x: 58, y: 2 }),
      ],
      [rArm.id]: [
        key(0, -15, { x: 36 }),
        key(300, -45, { x: 36 }),
        key(600, 5, { x: 36 }),
        key(900, -45, { x: 36 }),
        key(1200, -15, { x: 36 }),
      ],
      [rHand.id]: [
        key(0, 0, { x: 32 }),
        key(300, 30, { x: 32 }),
        key(600, -25, { x: 32 }),
        key(900, 30, { x: 32 }),
        key(1200, 0, { x: 32 }),
      ],
      [head.id]: [
        key(0, 0, { x: 14 }),
        key(600, 14, { x: 14 }),
        key(1200, 0, { x: 14 }),
      ],
      [torso.id]: [
        key(0, 0, { x: 14 }),
        key(600, -8, { x: 14 }),
        key(1200, 0, { x: 14 }),
      ],
    },
    spriteTracks: {},
    cameraTrack: [],
    audioClips: [
      {
        id: uid("aclip"),
        assetId: speech.id,
        name: "Реплика",
        startTime: 40,
        trimIn: 0,
        trimOut: null,
        volume: 0.9,
        muted: false,
      },
    ],
    events: [
      { id: uid("evt"), time: 0, kind: "lipsync", name: "Покой", mouthShape: "rest", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 60, kind: "lipsync", name: "П", mouthShape: "M", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 140, kind: "lipsync", name: "р", mouthShape: "E", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 240, kind: "lipsync", name: "и", mouthShape: "I", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 360, kind: "lipsync", name: "в", mouthShape: "FV", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 480, kind: "marker", name: "Взмах", payload: "wave-peak" },
      { id: uid("evt"), time: 520, kind: "lipsync", name: "е", mouthShape: "E", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 680, kind: "lipsync", name: "т", mouthShape: "M", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 820, kind: "lipsync", name: "!", mouthShape: "open", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 1050, kind: "lipsync", name: "Покой", mouthShape: "rest", spriteId: mouthSpr.id },
      { id: uid("evt"), time: 480, kind: "custom", name: "SFX", payload: "whoosh" },
    ],
  };

  const idle: Animation = {
    id: idleId,
    name: "Стойка",
    duration: 800,
    fps: 24,
    loop: true,
    boneTracks: {
      [torso.id]: [
        key(0, 0, { x: 14 }),
        key(400, 2, { x: 14 }),
        key(800, 0, { x: 14 }),
      ],
      [head.id]: [
        key(0, 0, { x: 14 }),
        key(400, -3, { x: 14 }),
        key(800, 0, { x: 14 }),
      ],
    },
    spriteTracks: {},
    cameraTrack: [],
    audioClips: [],
    events: [],
  };

  const compId = uid("comp");
  const camera = {
    ...defaultCamera(),
    y: 40,
    trackTarget: { kind: "bone" as const, id: head.id },
    trackSmoothing: 0.25,
    trackOffsetY: -20,
  };
  return {
    version: 2,
    name: "Персонаж-мульт",
    layers,
    activeLayerId: charId,
    bones,
    sprites,
    images: [],
    audioAssets: [speech],
    animations: [walk, wave, idle],
    activeAnimationId: waveId,
    compositions: [
      {
        id: compId,
        name: "Короткий мультик",
        clips: [
          { id: uid("clip"), animationId: idleId },
          { id: uid("clip"), animationId: waveId },
          { id: uid("clip"), animationId: walkId },
          { id: uid("clip"), animationId: walkId },
        ],
        loop: true,
        audioClips: [],
      },
    ],
    activeCompositionId: compId,
    camera,
  };
}

export function createEmptyProject(): Project {
  const { layers, charId } = defaultLayers();
  const root = bone("Корень", null, charId, 40, {
    x: 0,
    y: 0,
    rotation: -90,
    scaleX: 1,
    scaleY: 1,
  });
  const animId = uid("anim");
  const compId = uid("comp");
  return {
    version: 2,
    name: "Новый мультфильм",
    layers,
    activeLayerId: charId,
    bones: [root],
    sprites: [],
    images: [],
    audioAssets: [],
    animations: [
      {
        id: animId,
        name: "Анимация 1",
        duration: 2000,
        fps: 24,
        loop: true,
        boneTracks: {},
        spriteTracks: {},
        cameraTrack: [],
        audioClips: [],
        events: [],
      },
    ],
    activeAnimationId: animId,
    compositions: [
      {
        id: compId,
        name: "Мультик 1",
        clips: [{ id: uid("clip"), animationId: animId }],
        loop: true,
        audioClips: [],
      },
    ],
    activeCompositionId: compId,
    camera: defaultCamera(),
  };
}
