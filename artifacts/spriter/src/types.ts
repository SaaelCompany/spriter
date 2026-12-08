export type Vec2 = { x: number; y: number };

export type CurveType = "linear" | "easeIn" | "easeOut" | "easeInOut" | "instant";

export type Transform = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
};

export type Bone = {
  id: string;
  name: string;
  parentId: string | null;
  length: number;
  color: string;
  rest: Transform;
};

export type SpriteSlot = {
  id: string;
  name: string;
  boneId: string | null;
  imageId: string | null;
  /** Procedural fallback fill when no image */
  fill: string;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  local: Transform;
  zIndex: number;
  visible: boolean;
};

export type ImageAsset = {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
};

export type BoneKeyframe = Transform & {
  time: number;
  curve: CurveType;
};

export type SpriteKeyframe = Transform & {
  time: number;
  curve: CurveType;
  visible: boolean;
};

export type Animation = {
  id: string;
  name: string;
  duration: number;
  fps: number;
  loop: boolean;
  boneTracks: Record<string, BoneKeyframe[]>;
  spriteTracks: Record<string, SpriteKeyframe[]>;
};

export type Camera = {
  width: number;
  height: number;
};

export type Project = {
  version: 1;
  name: string;
  bones: Bone[];
  sprites: SpriteSlot[];
  images: ImageAsset[];
  animations: Animation[];
  activeAnimationId: string;
  camera: Camera;
};

export type Tool =
  | "select"
  | "rotate"
  | "scale"
  | "addBone"
  | "pan"
  | "ik";

export type EditMode = "setup" | "animate";

export type Selection =
  | { kind: "bone"; id: string }
  | { kind: "sprite"; id: string }
  | null;

export type WorldTransform = Transform & {
  worldX: number;
  worldY: number;
  worldRotation: number;
  worldScaleX: number;
  worldScaleY: number;
  tipX: number;
  tipY: number;
};
