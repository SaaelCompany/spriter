import type { Dispatch } from "react";
import { ProjectState, Bone, BoneTimelineKey } from "./types";
import { Action } from "./reducer";
import { getInterpolatedBones } from "./interpolation";

export function getDisplayedBones(state: ProjectState): Bone[] {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  if (!anim || anim.boneTimelines.length === 0) return state.entity.bones;
  return getInterpolatedBones(state.entity.bones, anim, state.currentFrame);
}

export function getDisplayedBone(state: ProjectState, boneId: string): Bone | undefined {
  return getDisplayedBones(state).find(b => b.id === boneId);
}

export function boneHasTimeline(state: ProjectState, boneId: string): boolean {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  if (!anim) return false;
  return anim.boneTimelines.some(t => t.boneId === boneId && t.keys.length > 0);
}

/** Write a bone edit to the current keyframe when auto-key or an existing timeline requires it. */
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
      payload: { boneId, frame: Math.round(state.currentFrame), transform },
    });
    return;
  }

  dispatch({ type: "UPDATE_BONE", payload: { id: boneId, ...patch } });
}
