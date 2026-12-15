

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
    
    const err = data?.error ?? data;
    const details = Array.isArray(err?.details) ? `: ${err.details.join(", ")}` : "";
    throw new Error((err?.message || `Request failed (${res.status})`) + details);
  }
  return data;
}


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
        void data;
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
