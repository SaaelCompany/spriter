import { ProjectState } from "./types";
import { normalizeProject } from "./normalize";

export function saveProject(state: ProjectState): void {
  const data = JSON.stringify({ version: 1, project: state }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.entity.name || "project"}.spriter.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function loadProject(file: File): Promise<ProjectState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);
        const project: ProjectState = normalizeProject(parsed.project || parsed);
        resolve(project);
      } catch (err) {
        reject(new Error("Invalid project file"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

export function importImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      resolve(result);
    };
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
}

export function exportAnimation(state: ProjectState): void {
  const anim = state.entity.animations.find(a => a.id === state.activeAnimationId);
  if (!anim) return;
  const exportData = {
    format: "spriter-web-export",
    entity: state.entity.name,
    animation: anim.name,
    fps: anim.fps,
    length: anim.length,
    loop: anim.loop,
    bones: state.entity.bones,
    boneTimelines: anim.boneTimelines,
    spriteTimelines: anim.spriteTimelines,
  };
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.entity.name}_${anim.name}.anim.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
