import { Bone, WorldTransform } from "./types";

export function degToRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

export function radToDeg(radians: number): number {
  return radians * (180 / Math.PI);
}

export function worldToParentLocal(
  worldX: number,
  worldY: number,
  parent: WorldTransform | null,
): { x: number; y: number } {
  if (!parent) return { x: worldX, y: worldY };
  const dx = worldX - parent.x;
  const dy = worldY - parent.y;
  const rad = -degToRad(parent.rotation);
  return {
    x: (dx * Math.cos(rad) - dy * Math.sin(rad)) / (parent.scaleX || 1),
    y: (dx * Math.sin(rad) + dy * Math.cos(rad)) / (parent.scaleY || 1),
  };
}

export function computeWorldTransforms(bones: Bone[]): Record<string, WorldTransform> {
  const worldTransforms: Record<string, WorldTransform> = {};
  
  // Helper to get or compute parent transform
  const getTransform = (boneId: string): WorldTransform => {
    if (worldTransforms[boneId]) {
      return worldTransforms[boneId];
    }
    
    const bone = bones.find(b => b.id === boneId);
    if (!bone) throw new Error(`Bone not found: ${boneId}`);
    
    if (!bone.parentId) {
      const w = {
        x: bone.x,
        y: bone.y,
        rotation: bone.rotation,
        scaleX: bone.scaleX,
        scaleY: bone.scaleY,
        alpha: bone.alpha,
        length: bone.length,
      };
      worldTransforms[boneId] = w;
      return w;
    }
    
    const parentW = getTransform(bone.parentId);
    const rad = degToRad(parentW.rotation);
    
    // Scale isn't fully inherited in Spriter by default, or it is but it's tricky.
    // For simplicity, we'll inherit position and rotation.
    // X and Y are offset by local X/Y rotated by parent's rotation, scaled by parent's scale.
    
    const scaledX = bone.x * parentW.scaleX;
    const scaledY = bone.y * parentW.scaleY;
    
    const worldX = parentW.x + (scaledX * Math.cos(rad) - scaledY * Math.sin(rad));
    const worldY = parentW.y + (scaledX * Math.sin(rad) + scaledY * Math.cos(rad));
    
    const worldRot = parentW.rotation + bone.rotation;
    
    const w = {
      x: worldX,
      y: worldY,
      rotation: worldRot,
      scaleX: parentW.scaleX * bone.scaleX,
      scaleY: parentW.scaleY * bone.scaleY,
      alpha: parentW.alpha * bone.alpha,
      length: bone.length,
    };
    
    worldTransforms[boneId] = w;
    return w;
  };
  
  for (const bone of bones) {
    getTransform(bone.id);
  }
  
  return worldTransforms;
}
