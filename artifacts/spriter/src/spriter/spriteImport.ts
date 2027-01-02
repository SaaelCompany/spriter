import type { Dispatch } from "react";
import { ProjectState } from "./types";
import { Action } from "./reducer";
import { importImage } from "./fileio";
import { resolveView } from "./resolve";
import { computeWorldTransforms } from "./transforms";
import { IDENTITY_WT, spriteLocalFromWorld } from "./spriteBind";

export async function importSpriteFiles(
  files: File[],
  state: ProjectState,
  dispatch: Dispatch<Action>,
  options: { boneId: string | null; origin?: { x: number; y: number }; pendingSlotId?: string | null },
) {
  const images = files.filter(file => file.type.startsWith("image/"));
  if (images.length === 0) return;

  const view = resolveView(state);
  const bones = computeWorldTransforms(view.bones);
  const boneWt = options.boneId ? bones[options.boneId] ?? IDENTITY_WT : IDENTITY_WT;
  const origin = options.origin ?? { x: boneWt.x, y: boneWt.y };

  for (let i = 0; i < images.length; i++) {
    const file = images[i];
    const image = await importImage(file);
    const name = file.name.replace(/\.[^.]+$/, "") || undefined;
    if (i === 0 && options.pendingSlotId) {
      dispatch({ type: "UPDATE_SLOT", payload: { id: options.pendingSlotId, image, name } });
      continue;
    }
    const placeIndex = i;
    const local = spriteLocalFromWorld({
      x: origin.x + placeIndex * 56,
      y: origin.y,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    }, boneWt);
    dispatch({
      type: "ADD_SLOT",
      payload: { boneId: options.boneId, name, image, ...local },
    });
  }
}
