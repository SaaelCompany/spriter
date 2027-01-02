import type { Dispatch } from "react";
import { ProjectState, Bone, BoneTimelineKey, SpriteSlot, SpriteTimelineKey, CameraSettings } from "./types";
import { Action, cameraKeyFromState, spriteTransformOf } from "./reducer";
import { getInterpolatedBones, getInterpolatedSprites, getInterpolatedCamera } from "./interpolation";
import { resolveView } from "./resolve";

export function getDisplayedBones(state: ProjectState): Bone[] {
  return resolveView(state).bones;
}

export function getDisplayedBone(state: ProjectState, boneId: string): Bone | undefined {
  return getDisplayedBones(state).find(b => b.id === boneId);
}

export function getDisplayedSlots(state: ProjectState): SpriteSlot[] {
  return resolveView(state).slots;
}

export function getDisplayedSlot(state: ProjectState, slotId: string): SpriteSlot | undefined {
  return getDisplayedSlots(state).find(s => s.id === slotId);
}

export function getDisplayedCamera(state: ProjectState): CameraSettings {
  return resolveView(state).camera;
}

export function boneHasTimeline(state: ProjectState, boneId: string): boolean {
  const anim = resolveView(state).anim;
  if (!anim) return false;
  return anim.boneTimelines.some(t => t.boneId === boneId && t.keys.length > 0);
}

export function slotHasTimeline(state: ProjectState, slotId: string): boolean {
  const anim = resolveView(state).anim;
  if (!anim) return false;
  return (anim.spriteTimelines ?? []).some(t => t.slotId === slotId && t.keys.length > 0);
}

export function cameraHasTimeline(state: ProjectState): boolean {
  const anim = resolveView(state).anim;
  return (anim?.cameraKeys?.length ?? 0) > 0;
}

export function applyBoneEdit(
  state: ProjectState,
  dispatch: Dispatch<Action>,
  boneId: string,
  patch: Partial<Bone>,
) {
  const displayed = getDisplayedBone(state, boneId);
  if (!displayed) return;

  if (state.autoKey || boneHasTimeline(state, boneId)) {
    const transform: BoneTimelineKey["transform"] = {
      x: displayed.x,
      y: displayed.y,
      rotation: displayed.rotation,
      scaleX: displayed.scaleX,
      scaleY: displayed.scaleY,
      alpha: displayed.alpha,
      length: displayed.length,
      ...patch,
    };
    dispatch({
      type: "ADD_KEYFRAME",
      payload: { boneId, frame: Math.round(resolveView(state).frame), transform },
    });
    return;
  }

  dispatch({ type: "UPDATE_BONE", payload: { id: boneId, ...patch } });
}

export function applySlotEdit(
  state: ProjectState,
  dispatch: Dispatch<Action>,
  slotId: string,
  patch: Partial<SpriteSlot>,
) {
  const displayed = getDisplayedSlot(state, slotId);
  if (!displayed) return;

  const structural = patch.name !== undefined || patch.image !== undefined || patch.boneId !== undefined;
  if (structural) {
    dispatch({ type: "UPDATE_SLOT", payload: { id: slotId, ...patch } });
    if (patch.name !== undefined || patch.image !== undefined || patch.boneId !== undefined) {
      const transformPatch = { ...patch };
      delete transformPatch.name;
      delete transformPatch.image;
      delete transformPatch.boneId;
      if (Object.keys(transformPatch).length === 0) return;
    }
  }

  if (state.autoKey || slotHasTimeline(state, slotId)) {
    const transform: SpriteTimelineKey["transform"] = {
      ...spriteTransformOf(displayed),
      ...patch,
    };
    dispatch({
      type: "ADD_SPRITE_KEYFRAME",
      payload: { slotId, frame: Math.round(resolveView(state).frame), transform },
    });
    if (!structural) return;
  }

  if (!structural) {
    dispatch({ type: "UPDATE_SLOT", payload: { id: slotId, ...patch } });
  }
}

export function applyCameraEdit(
  state: ProjectState,
  dispatch: Dispatch<Action>,
  patch: Partial<CameraSettings>,
) {
  const displayed = getDisplayedCamera(state);
  dispatch({ type: "UPDATE_CAMERA", payload: { ...cameraKeyFromState({ ...state, camera: displayed }), ...patch, visible: patch.visible ?? displayed.visible } });
}
