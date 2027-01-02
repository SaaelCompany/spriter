const cache = new Map<string, HTMLImageElement>();
const listeners = new Set<() => void>();

export function subscribeImages(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notify() {
  for (const listener of listeners) listener();
}

export function getCachedImage(src: string): HTMLImageElement | null {
  if (!src) return null;
  const existing = cache.get(src);
  if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;

  const img = new Image();
  cache.set(src, img);
  img.onload = () => notify();
  img.onerror = () => notify();
  img.src = src;
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export async function preloadImages(sources: Array<string | null | undefined>): Promise<void> {
  const unique = [...new Set(sources.filter((src): src is string => !!src))];
  await Promise.all(unique.map(src => new Promise<void>(resolve => {
    const existing = cache.get(src);
    if (existing?.complete) {
      resolve();
      return;
    }
    const img = existing ?? new Image();
    if (!existing) cache.set(src, img);
    const done = () => { notify(); resolve(); };
    img.onload = done;
    img.onerror = done;
    if (!existing) img.src = src;
    else if (img.complete) done();
  })));
}

export function collectProjectImages(state: {
  background: { image: string | null };
  entity: { spriteSlots: { image: string | null }[] };
  mouthImages: { closed: string | null; mid: string | null; open: string | null };
}): string[] {
  return [
    state.background.image,
    state.mouthImages.closed,
    state.mouthImages.mid,
    state.mouthImages.open,
    ...state.entity.spriteSlots.map(slot => slot.image),
  ].filter((src): src is string => !!src);
}
