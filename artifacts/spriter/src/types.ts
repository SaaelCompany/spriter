export type Vec2 = { x: number; y: number };

export type CurveType = "linear" | "easeIn" | "easeOut" | "easeInOut" | "instant";

export type Transform = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
};

export type Layer = {
  id: string;
  name: string;
  /** Lower draws further back */
  order: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  kind: "background" | "content";
};

export type Bone = {
  id: string;
  name: string;
  parentId: string | null;
  layerId: string;
  length: number;
  color: string;
  rest: Transform;
};

export type SpriteSlot = {
  id: string;
  name: string;
  boneId: string | null;
  layerId: string;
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

/** One clip in a cartoon montage (plays after previous clips). */
export type CompositionClip = {
  id: string;
  animationId: string;
};

/** Ordered sequence of animations = a cartoon. */
export type Composition = {
  id: string;
  name: string;
  clips: CompositionClip[];
  loop: boolean;
};

export type Camera = {
  width: number;
  height: number;
};

export type Project = {
  version: 2;
  name: string;
  layers: Layer[];
  activeLayerId: string;
  bones: Bone[];
  sprites: SpriteSlot[];
  images: ImageAsset[];
  animations: Animation[];
  activeAnimationId: string;
  compositions: Composition[];
  activeCompositionId: string;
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

/** Edit a single clip vs preview/edit the assembled cartoon. */
export type PlayMode = "animation" | "composition";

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

export type LeftTab = "hierarchy" | "layers" | "montage";
