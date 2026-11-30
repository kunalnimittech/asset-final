import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// Hardware (ASSET) and software (LICENSE + seats). See backend/src/modules/assets.

export const hardwareQuery = () =>
  queryOptions({ queryKey: ["assets", "hardware"], queryFn: () => api("/assets/hardware"), staleTime: 30_000 });

export const mySoftwareQuery = () =>
  queryOptions({ queryKey: ["assets", "software", "mine"], queryFn: () => api("/assets/software/mine"), staleTime: 30_000 });

export const licensesQuery = () =>
  queryOptions({ queryKey: ["assets", "software", "licenses"], queryFn: () => api("/assets/software/licenses"), staleTime: 30_000 });

export const peopleQuery = () =>
  queryOptions({ queryKey: ["assets", "people"], queryFn: () => api("/assets/people"), staleTime: 5 * 60_000 });
