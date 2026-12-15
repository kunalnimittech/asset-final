import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";


export const openapiQuery = () =>
  queryOptions({ queryKey: ["openapi"], queryFn: () => api("/openapi.json"), staleTime: 60 * 60_000 });
