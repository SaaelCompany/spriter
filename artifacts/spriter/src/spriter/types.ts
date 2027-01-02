export type CurveType = "linear" | "instant" | "quadratic" | "cubic";

export interface Keyframe {
  time: number;
  curveType: CurveType;
}

export interface Transform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}

export interface BoneTransform extends Transform {
  length: number;
}

export interface SpriteTransform extends Transform {
  pivotX: number;
  pivotY: number;
  zIndex: number;
}

export interface BoneTimelineKey extends Keyframe {
  transform: BoneTransform;
}

export interface SpriteTimelineKey extends Keyframe {
  transform: SpriteTransform;
}

export interface BoneTimeline {
  boneId: string;
  keys: BoneTimelineKey[];
}

export interface SpriteTimeline {
  slotId: string;
  keys: SpriteTimelineKey[];
}

export interface Animation {
  id: string;
  name: string;
  length: number;
  fps: number;
  loop: boolean;
  boneTimelines: BoneTimeline[];
  spriteTimelines: SpriteTimeline[];
}

export interface Bone extends BoneTransform {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
}

export interface SpriteSlot extends SpriteTransform {
  id: string;
  name: string;
  boneId: string | null;   // null = world-space, not attached to any bone
  image: string | null;
}

export interface Entity {
  id: string;
  name: string;
  bones: Bone[];
  spriteSlots: SpriteSlot[];
  animations: Animation[];
}

export interface BackgroundSettings {
  type: "transparent" | "color" | "gradient" | "image";
  color: string;
  color2: string;
  gradientAngle: number;
  image: string | null;
}

export interface CameraSettings {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  visible: boolean;
}

export interface OnionSkinSettings {
  enabled: boolean;
  before: number;   // number of ghost frames to show before current
  after: number;    // number of ghost frames to show after current
  step: number;     // frame interval between ghosts (e.g. 2 = every 2nd frame)
  opacity: number;  // max opacity for nearest ghost (0–1)
}

export interface ProjectState {
  entity: Entity;
  activeAnimationId: string;
  currentFrame: number;
  isPlaying: boolean;
  selectedBoneId: string | null;
  selectedSlotId: string | null;
  tool: "select" | "rotate" | "scale" | "add_bone" | "pan" | "ik";
  zoom: number;
  panX: number;
  panY: number;
  showGrid: boolean;
  snap: boolean;
  autoKey: boolean;
  onionSkin: OnionSkinSettings;
  background: BackgroundSettings;
  camera: CameraSettings;
  showExportModal: boolean;
}

export interface WorldTransform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  length?: number;
}
