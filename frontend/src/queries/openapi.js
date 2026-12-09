import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

/**
 * The API's own description, served by the backend at /api/openapi.json.
 * The Developer page draws itself from this, so the page can never drift
 * from what the server actually does.
 */
export const openapiQuery = () =>
  queryOptions({ queryKey: ["openapi"], queryFn: () => api("/openapi.json"), staleTime: 60 * 60_000 });
