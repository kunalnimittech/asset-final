import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";



export const hardwareQuery = () =>
  queryOptions({ queryKey: ["assets", "hardware"], queryFn: () => api("/assets/hardware"), staleTime: 30_000 });

export const mySoftwareQuery = () =>
  queryOptions({ queryKey: ["assets", "software", "mine"], queryFn: () => api("/assets/software/mine"), staleTime: 30_000 });

export const licensesQuery = () =>
  queryOptions({ queryKey: ["assets", "software", "licenses"], queryFn: () => api("/assets/software/licenses"), staleTime: 30_000 });

export const peopleQuery = () =>
  queryOptions({ queryKey: ["assets", "people"], queryFn: () => api("/assets/people"), staleTime: 5 * 60_000 });


export const givenQuery = () =>
  queryOptions({ queryKey: ["assets", "given"], queryFn: () => api("/assets/given"), staleTime: 30_000 });


export const teamQuery = () =>
  queryOptions({ queryKey: ["assets", "team"], queryFn: () => api("/assets/team"), staleTime: 30_000 });


export const stockLevelsQuery = () =>
  queryOptions({ queryKey: ["assets", "stock"], queryFn: () => api("/assets/stock"), staleTime: 30_000 });


export const assetQuery = (code) =>
  queryOptions({ queryKey: ["assets", "one", String(code).toUpperCase()], queryFn: () => api(`/assets/scan/${encodeURIComponent(code)}`), staleTime: 30_000 });
