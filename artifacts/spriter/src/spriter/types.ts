export type CurveType = "linear" | "instant" | "quadratic" | "cubic";

export type MouthShape = "closed" | "mid" | "open";

export type PlayMode = "animation" | "scene";

export type KeyKind = "bone" | "sprite" | "camera" | "event" | "audio";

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

export interface CameraTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface BoneTimelineKey extends Keyframe {
  transform: BoneTransform;
}

export interface SpriteTimelineKey extends Keyframe {
  transform: SpriteTransform;
}

export interface CameraTimelineKey extends Keyframe {
  transform: CameraTransform;
}

export interface BoneTimeline {
  boneId: string;
  keys: BoneTimelineKey[];
}

export interface SpriteTimeline {
  slotId: string;
  keys: SpriteTimelineKey[];
}

export interface AudioAsset {
  id: string;
  name: string;
  dataUrl: string;
  duration: number;
}

export interface AudioClip {
  id: string;
  assetId: string;
  name: string;
  start: number;
  duration: number;
  volume: number;
  offset: number;
}

export interface AnimEvent {
  id: string;
  time: number;
  mouth: MouthShape;
}

export interface Animation {
  id: string;
  name: string;
  length: number;
  fps: number;
  loop: boolean;
  boneTimelines: BoneTimeline[];
  spriteTimelines: SpriteTimeline[];
  cameraKeys: CameraTimelineKey[];
  audioClips: AudioClip[];
  events: AnimEvent[];
}

export interface SceneClip {
  id: string;
  animationId: string;
  start: number;
  duration: number;
}

export interface Scene {
  id: string;
  name: string;
  fps: number;
  length: number;
  clips: SceneClip[];
  audioClips: AudioClip[];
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
  boneId: string | null;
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

export interface CameraSettings extends CameraTransform {
  visible: boolean;
}

export interface OnionSkinSettings {
  enabled: boolean;
  before: number;
  after: number;
  step: number;
  opacity: number;
}

export interface MouthImages {
  closed: string | null;
  mid: string | null;
  open: string | null;
}

export interface SelectedKey {
  kind: KeyKind;
  id: string;
  time: number;
}

export interface ProjectState {
  entity: Entity;
  activeAnimationId: string;
  currentFrame: number;
  isPlaying: boolean;
  selectedBoneId: string | null;
  selectedSlotId: string | null;
  selectedCamera: boolean;
  selectedKey: SelectedKey | null;
  tool: "select" | "rotate" | "scale" | "add_bone" | "pan" | "ik";
  zoom: number;
  panX: number;
  panY: number;
  showGrid: boolean;
  snap: boolean;
  autoKey: boolean;
  showBones: boolean;
  onionSkin: OnionSkinSettings;
  background: BackgroundSettings;
  camera: CameraSettings;
  showExportModal: boolean;
  playMode: PlayMode;
  activeSceneId: string | null;
  scenes: Scene[];
  audioAssets: AudioAsset[];
  mouthSlotId: string | null;
  mouthImages: MouthImages;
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

export interface ResolvedView {
  anim: Animation | null;
  frame: number;
  fps: number;
  length: number;
  loop: boolean;
  camera: CameraSettings;
  bones: Bone[];
  slots: SpriteSlot[];
  mouth: MouthShape | null;
}
