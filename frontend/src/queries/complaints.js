import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";



export const complaintsQuery = () =>
  queryOptions({ queryKey: ["complaints"], queryFn: () => api("/complaints"), staleTime: 30_000 });

export const complaintQuery = (id) =>
  queryOptions({ queryKey: ["complaints", String(id)], queryFn: () => api(`/complaints/${id}`), staleTime: 30_000 });


export const myItemsQuery = () =>
  queryOptions({ queryKey: ["complaints", "my-items"], queryFn: () => api("/complaints/my-items"), staleTime: 60_000 });


export const UPLOAD_MAX_MB = 4;
export const MAX_ATTACHMENTS = 6;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime";
export const PRIORITIES = ["Low", "Medium", "High"];
export const PRIORITY_TONE = { Low: "muted", Medium: "wait", High: "bad" };
