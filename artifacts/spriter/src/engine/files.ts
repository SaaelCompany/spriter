export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function imageSize(
  dataUrl: string,
): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function readImageFiles(files: File[]): Promise<
  Array<{ name: string; dataUrl: string; width: number; height: number }>
> {
  const images = files.filter((f) => f.type.startsWith("image/"));
  return Promise.all(
    images.map(async (file) => {
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await imageSize(dataUrl);
      return {
        name: file.name.replace(/\.[^.]+$/, "") || "Спрайт",
        dataUrl,
        width: dims.w,
        height: dims.h,
      };
    }),
  );
}
