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

/** What you handed out (manager) or everyone handed out (asset staff), returned ones included. */
export const givenQuery = () =>
  queryOptions({ queryKey: ["assets", "given"], queryFn: () => api("/assets/given"), staleTime: 30_000 });

/** What the people who report to you hold right now (manager). */
export const teamQuery = () =>
  queryOptions({ queryKey: ["assets", "team"], queryFn: () => api("/assets/team"), staleTime: 30_000 });

/** Per product: available, in use, still wanted by requests (Inventory page). */
export const stockLevelsQuery = () =>
  queryOptions({ queryKey: ["assets", "stock"], queryFn: () => api("/assets/stock"), staleTime: 30_000 });

/** One asset by what's on its label (barcode NT-… or asset number AST-…). */
export const assetQuery = (code) =>
  queryOptions({ queryKey: ["assets", "one", String(code).toUpperCase()], queryFn: () => api(`/assets/scan/${encodeURIComponent(code)}`), staleTime: 30_000 });
