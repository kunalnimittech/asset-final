import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";






export const teamQuery = () => queryOptions({ queryKey: ["team"], queryFn: () => api("/team"), staleTime: 30_000 });

export const teamMemberQuery = (id) => queryOptions({ queryKey: ["team", String(id)], queryFn: () => api(`/team/${id}`), staleTime: 30_000 });


export const invitableQuery = () => queryOptions({ queryKey: ["team", "invitable"], queryFn: () => api("/team/invitable"), staleTime: 60_000 });


export const sentInvitesQuery = () => queryOptions({ queryKey: ["team", "invites", "sent"], queryFn: () => api("/team/invites"), staleTime: 30_000 });


export const myInvitesQuery = () => queryOptions({ queryKey: ["team", "invites", "mine"], queryFn: () => api("/team/invites/mine"), staleTime: 30_000 });


export const INVITE_TONE = { Pending: "wait", Accepted: "ok", Declined: "bad", Withdrawn: "muted", Lapsed: "muted" };
