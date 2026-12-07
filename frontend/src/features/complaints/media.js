// Helpers for photos and videos on complaints.

/** In-page camera needs getUserMedia, which browsers allow only on https (or localhost). */
export const cameraSupported = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext;

const MAX_SIDE = 1920;
const SHRINK_OVER = 1024 * 1024; // photos over 1 MB are made smaller

/**
 * A phone photo is 3 to 5 MB; at 1920 px and JPEG quality 0.85 it's about
 * 300 to 600 KB and still sharp enough to see a cracked screen. Photos the
 * browser can't draw (HEIC outside Safari) are kept as they are.
 */
export async function shrinkPhoto(file) {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size <= SHRINK_OVER) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
