import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// Complaints (backend/src/modules/complaints). Cached in Redis on the server.

export const complaintsQuery = () =>
  queryOptions({ queryKey: ["complaints"], queryFn: () => api("/complaints"), staleTime: 30_000 });

export const complaintQuery = (id) =>
  queryOptions({ queryKey: ["complaints", String(id)], queryFn: () => api(`/complaints/${id}`), staleTime: 30_000 });

/** Your laptops and software seats, for "which one has the problem?". */
export const myItemsQuery = () =>
  queryOptions({ queryKey: ["complaints", "my-items"], queryFn: () => api("/complaints/my-items"), staleTime: 60_000 });

// Same limits as the backend (middleware/upload.js, UPLOAD_MAX_MB, MAX_ATTACHMENTS).
export const UPLOAD_MAX_MB = 4;
export const MAX_ATTACHMENTS = 6;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime";
export const PRIORITIES = ["Low", "Medium", "High"];
export const PRIORITY_TONE = { Low: "muted", Medium: "wait", High: "bad" };
