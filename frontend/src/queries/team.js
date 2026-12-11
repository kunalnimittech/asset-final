import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// My team (backend/src/modules/team): what a manager sees about the people who
// report to them. Read only — every action still lives on the complaint, the
// request or the job itself. The server refuses anybody who isn't theirs, so
// these need no filtering here.

export const teamQuery = () => queryOptions({ queryKey: ["team"], queryFn: () => api("/team"), staleTime: 30_000 });

export const teamMemberQuery = (id) => queryOptions({ queryKey: ["team", String(id)], queryFn: () => api(`/team/${id}`), staleTime: 30_000 });

/** Who this manager may ask: active people with no manager yet. */
export const invitableQuery = () => queryOptions({ queryKey: ["team", "invitable"], queryFn: () => api("/team/invitable"), staleTime: 60_000 });

/** What this manager has asked, answered ones included. */
export const sentInvitesQuery = () => queryOptions({ queryKey: ["team", "invites", "sent"], queryFn: () => api("/team/invites"), staleTime: 30_000 });

/**
 * Invitations waiting on me. Anybody signed in may have one, so the dashboard
 * asks for this whatever their role — almost always an empty list.
 */
export const myInvitesQuery = () => queryOptions({ queryKey: ["team", "invites", "mine"], queryFn: () => api("/team/invites/mine"), staleTime: 30_000 });

/** The statuses an invitation passes through (backend: team.service.js INVITE). */
export const INVITE_TONE = { Pending: "wait", Accepted: "ok", Declined: "bad", Withdrawn: "muted", Lapsed: "muted" };
