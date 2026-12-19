/**
 * Shrinks a photo in the browser, so uploads are quick on a slow connection.
 * `transparent` keeps a logo's see-through background, which JPEG would paint black.
 */
export async function resizeImage(file: File, maxSide: number, transparent = false): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("resize"))), transparent && file.type !== "image/jpeg" ? "image/png" : "image/jpeg", 0.82));
}
