import type { Project, Selection, SelectionItem } from "../types";

export function selectionItems(selection: Selection): SelectionItem[] {
  if (!selection || selection.kind === "camera") return [];
  if (selection.kind === "multi") return selection.items;
  return [selection];
}

export function makeSelection(items: SelectionItem[]): Selection {
  const seen = new Set<string>();
  const unique: SelectionItem[] = [];
  for (const item of items) {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  if (!unique.length) return null;
  if (unique.length === 1) return unique[0];
  return { kind: "multi", items: unique };
}

export function isItemSelected(
  selection: Selection,
  kind: SelectionItem["kind"],
  id: string,
): boolean {
  return selectionItems(selection).some(
    (item) => item.kind === kind && item.id === id,
  );
}

export function selectedBoneIds(selection: Selection): Set<string> {
  return new Set(
    selectionItems(selection)
      .filter((item) => item.kind === "bone")
      .map((item) => item.id),
  );
}

export function selectedSpriteIds(selection: Selection): Set<string> {
  return new Set(
    selectionItems(selection)
      .filter((item) => item.kind === "sprite")
      .map((item) => item.id),
  );
}

export function toggleSelectionItem(
  selection: Selection,
  item: SelectionItem,
): Selection {
  const items = selectionItems(selection);
  if (items.some((x) => x.kind === item.kind && x.id === item.id)) {
    return makeSelection(
      items.filter((x) => !(x.kind === item.kind && x.id === item.id)),
    );
  }
  return makeSelection([...items, item]);
}

export function primaryBoneId(selection: Selection): string | null {
  if (selection?.kind === "bone") return selection.id;
  if (selection?.kind === "multi") {
    return selection.items.find((item) => item.kind === "bone")?.id ?? null;
  }
  return null;
}

export function allSelectableItems(project: Project): SelectionItem[] {
  const layerOk = (layerId: string) => {
    const layer = project.layers.find((l) => l.id === layerId);
    return layer?.visible !== false && !layer?.locked;
  };
  const items: SelectionItem[] = [];
  for (const bone of project.bones) {
    if (layerOk(bone.layerId)) items.push({ kind: "bone", id: bone.id });
  }
  for (const sprite of project.sprites) {
    if (sprite.visible && layerOk(sprite.layerId)) {
      items.push({ kind: "sprite", id: sprite.id });
    }
  }
  return items;
}
