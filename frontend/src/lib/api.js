// Small JSON client for the backend (/api is same-origin: Vite proxy in dev,
// api/proxy.js on Vercel). Throws an Error with the server's message.
export async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Make sure the backend is running and try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // The backend's errorHandler sends { error: { message, details } }.
    const err = data?.error ?? data;
    const details = Array.isArray(err?.details) ? `: ${err.details.join(", ")}` : "";
    throw new Error((err?.message || `Request failed (${res.status})`) + details);
  }
  return data;
}

/**
 * Upload one file as multipart/form-data (field "file"), reporting progress
 * (0..1) as it goes. XHR rather than fetch: fetch can't report upload progress.
 */
export function uploadFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onerror = () => reject(new Error("Can't reach the server. Check your connection and try again."));
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON (e.g. a proxy's "request too large" page) */
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      const err = data?.error ?? data;
      reject(new Error(err?.message || (xhr.status === 413 ? "That file is too large to upload." : `Upload failed (${xhr.status})`)));
    };
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
