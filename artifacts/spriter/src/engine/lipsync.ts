import type {
  MouthShape,
  SpriteSlot,
  TimelineEvent,
} from "../types";

export const MOUTH_SHAPES: { id: MouthShape; label: string }[] = [
  { id: "rest", label: "Покой" },
  { id: "M", label: "M / B / P" },
  { id: "A", label: "A" },
  { id: "E", label: "E" },
  { id: "I", label: "I" },
  { id: "O", label: "O" },
  { id: "U", label: "U" },
  { id: "FV", label: "F / V" },
  { id: "L", label: "L" },
  { id: "WQ", label: "W / Q" },
  { id: "open", label: "Открыт" },
];

const SHAPE_LOOK: Record<
  MouthShape,
  { width: number; height: number; fill: string }
> = {
  rest: { width: 14, height: 5, fill: "#c45c4a" },
  M: { width: 16, height: 3, fill: "#8a3a32" },
  A: { width: 18, height: 16, fill: "#5c1f28" },
  E: { width: 22, height: 10, fill: "#7a2f38" },
  I: { width: 12, height: 12, fill: "#6b2830" },
  O: { width: 12, height: 14, fill: "#5c1f28" },
  U: { width: 9, height: 12, fill: "#5c1f28" },
  FV: { width: 18, height: 6, fill: "#a04a40" },
  L: { width: 16, height: 9, fill: "#8a3a32" },
  WQ: { width: 10, height: 10, fill: "#6b2830" },
  open: { width: 16, height: 18, fill: "#4a1520" },
};

export function isMouthSprite(sprite: SpriteSlot): boolean {
  const n = sprite.name.toLowerCase();
  return n.includes("рот") || n.includes("mouth") || n.includes("губа");
}

export function findMouthSpriteId(
  sprites: SpriteSlot[],
  preferredId?: string | null,
): string | null {
  if (preferredId && sprites.some((s) => s.id === preferredId)) return preferredId;
  return sprites.find(isMouthSprite)?.id ?? null;
}

/** Latest lipsync event at or before time (holds until next). */
export function activeLipsyncEvent(
  events: TimelineEvent[] | undefined,
  time: number,
): TimelineEvent | null {
  const list = (events ?? [])
    .filter((e) => e.kind === "lipsync")
    .sort((a, b) => a.time - b.time);
  let current: TimelineEvent | null = null;
  for (const e of list) {
    if (e.time <= time) current = e;
    else break;
  }
  return current;
}

export type MouthOverride = {
  width: number;
  height: number;
  fill: string;
  shape: MouthShape;
};

export function mouthOverrideFromEvent(
  event: TimelineEvent | null,
): MouthOverride | null {
  if (!event?.mouthShape) return null;
  const look = SHAPE_LOOK[event.mouthShape] ?? SHAPE_LOOK.rest;
  return { ...look, shape: event.mouthShape };
}

export function applyMouthOverrides(
  sprites: SpriteSlot[],
  events: TimelineEvent[] | undefined,
  time: number,
): SpriteSlot[] {
  const ev = activeLipsyncEvent(events, time);
  const override = mouthOverrideFromEvent(ev);
  if (!override) return sprites;
  const mouthId = findMouthSpriteId(sprites, ev?.spriteId);
  if (!mouthId) return sprites;
  return sprites.map((s) =>
    s.id === mouthId
      ? {
          ...s,
          width: override.width,
          height: override.height,
          fill: override.fill,
        }
      : s,
  );
}
