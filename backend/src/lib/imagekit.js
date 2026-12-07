import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

// ImageKit holds the photos and videos people attach to complaints; Postgres
// keeps only their links. Talks to ImageKit's REST API directly (upload +
// delete), so there's no SDK to keep up to date.
//
//   multer (memory) --file bytes--> uploadFile() --> ImageKit
//                                        |
//                                        +-- { url, fileId, filePath, ... } --> Postgres
//
// Keys: backend/.env IMAGEKIT_PUBLIC_KEY / _PRIVATE_KEY / _URL_ENDPOINT
// (imagekit.io -> Developer options). The private key never leaves the server.

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";
const FILES_URL = "https://api.imagekit.io/v1/files";

export const imagekitEnabled = Boolean(env.imagekit.privateKey && env.imagekit.urlEndpoint);

if (!imagekitEnabled) console.log("[imagekit] not configured — complaints work, but photos and videos can't be attached");

// Basic auth: the private key is the user name, the password is empty.
const authHeader = () => `Basic ${Buffer.from(`${env.imagekit.privateKey}:`).toString("base64")}`;

/** "Esha Sharma" -> "esha-sharma": safe in a folder name and a URL. */
export const slug = (text, fallback = "unknown") =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || fallback;

/** The app's top folder + the given parts: /nimittech-assets/complaints/esha-sharma/ast-00012-dell-latitude-5440 */
export const folderPath = (...parts) => `/${[env.imagekit.folder, ...parts].filter(Boolean).join("/")}`;

/**
 * Upload one file (bytes in memory, from multer) into `folder` as `fileName`.
 * Returns ImageKit's answer: { fileId, url, thumbnailUrl, filePath, size, ... }.
 */
export async function uploadFile({ buffer, mimeType, fileName, folder, tags = [] }) {
  if (!imagekitEnabled) throw new ApiError(503, "Photo and video upload isn't set up yet (ImageKit keys missing on the server).");

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), fileName);
  form.append("fileName", fileName);
  form.append("folder", folder);
  // A second upload with the same name gets a suffix instead of replacing the first.
  form.append("useUniqueFileName", "true");
  if (tags.length) form.append("tags", tags.join(","));

  let res;
  try {
    res = await fetch(UPLOAD_URL, { method: "POST", headers: { Authorization: authHeader() }, body: form });
  } catch {
    throw new ApiError(502, "Couldn't reach ImageKit to upload the file. Try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    console.error("[imagekit] upload failed", res.status, data?.message);
    throw new ApiError(502, `ImageKit refused the upload${data?.message ? `: ${data.message}` : ""}`);
  }
  return data;
}

/** Delete a file from ImageKit. A file that's already gone counts as deleted. */
export async function deleteFile(fileId) {
  if (!imagekitEnabled || !fileId) return;
  let res;
  try {
    res = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}`, { method: "DELETE", headers: { Authorization: authHeader() } });
  } catch {
    throw new ApiError(502, "Couldn't reach ImageKit to delete the file. Try again.");
  }
  if (!res.ok && res.status !== 404) {
    const data = await res.json().catch(() => null);
    console.error("[imagekit] delete failed", res.status, data?.message);
    throw new ApiError(502, "ImageKit couldn't delete the file. Try again.");
  }
}
