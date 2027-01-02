import { AnimEvent, BoneTimelineKey, CameraTimelineKey, SpriteTimelineKey } from "./types";

export interface KeyClipboard {
  bones: { boneId: string; key: BoneTimelineKey }[];
  sprites: { slotId: string; key: SpriteTimelineKey }[];
  camera: CameraTimelineKey | null;
  events: AnimEvent[];
}

let clipboard: KeyClipboard | null = null;

export function setKeyClipboard(next: KeyClipboard | null) {
  clipboard = next;
}

export function getKeyClipboard(): KeyClipboard | null {
  return clipboard;
}
