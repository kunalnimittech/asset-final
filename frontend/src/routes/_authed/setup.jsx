import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Search, UserPlus, X } from "lucide-react";
import { guard } from "../../lib/guard";
import { api } from "../../lib/api";
import { UserAvatar } from "../../components/UserAvatar";
import { can, isManager } from "../../lib/access";
import { PermissionPanel } from "../../features/setup/PermissionPanel";
import { overrideCounts, permissionCatalogQuery } from "../../queries/permissions";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { SkeletonTable } from "../../components/Skeleton";
import "../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/setup")({
  beforeLoad: guard("setup"),
  component: SetupPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const MIN_PASSWORD = 8;
const usersQuery = { queryKey: ["users"], queryFn: () => api("/users") };
const rolesQuery = {
  queryKey: ["roles"],
  queryFn: () => api("/roles"),
  staleTime: 5 * 60_000,
};

function SetupPage() {
  const { user: me } = Route.useRouteContext();
  const users = useQuery(usersQuery);
  const roles = useQuery(rolesQuery);
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null); // whose permissions are open
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all"); // all | a role key | inactive
  const managesUsers = can(me, "users.manage");
  const managesPerms = can(me, "permissions.manage");
  // Warm the permission list so the first dropdown opens at once.
  useQuery({ ...permissionCatalogQuery, enabled: managesPerms });

  // One mutation for every inline change (role, manager, status).
  const change = useMutation({
    mutationFn: ({ id, ...body }) => api(`/users/${id}`, { method: "PATCH", body }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["users"], (list) => list?.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
    },
  });

  const all = users.data ?? [];
  const active = all.filter((u) => u.status !== "Inactive");
  const counts = active.reduce((acc, u) => ({ ...acc, [u.role]: (acc[u.role] ?? 0) + 1 }), {});
  const ready = users.data && roles.data;

  // A role tile (or "Switched off") narrows the list; the box searches name and email.
  const inFilter = filter === "all" ? all : filter === "inactive" ? all.filter((u) => u.status === "Inactive") : active.filter((u) => u.role === filter);
  const q = search.trim().toLowerCase();
  const shown = q ? inFilter.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q)) : inFilter;
  const page = usePage(shown, { reset: `${filter}|${q}` });
  const inactiveCount = all.length - active.length;

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Setup</h1>
          <p>People and their roles. A role gives a set of permissions; open Permissions on anyone to give them more, or take some away.</p>
        </div>
        {!adding && managesUsers && (
          <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>
            <UserPlus {...ICON} />
            Add user
          </button>
        )}
      </div>

      {adding && ready && <AddUser roles={roles.data} managers={active.filter(isManager)} onDone={() => setAdding(false)} />}

      {/* One column per role, so adding a role never wraps the row. Each tile
          also filters the list below it. */}
      <section className="stats stats--roles" aria-label="Active people per role" style={{ "--cols": roles.data?.length || 6 }}>
        {(roles.data ?? []).map((r) => (
          <button
            key={r.key}
            type="button"
            className="stat stat--pick"
            aria-pressed={filter === r.key}
            onClick={() => setFilter((f) => (f === r.key ? "all" : r.key))}
          >
            <span className="stat__label">{r.name}</span>
            <div className="stat__value">{users.data ? (counts[r.key] ?? 0) : "—"}</div>
          </button>
        ))}
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel__head">
          <h2>Users</h2>
          <p>Role and manager changes apply the next time that person loads a page. Deactivating signs them out at once.</p>
        </div>
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Which people">
              <button type="button" role="tab" aria-selected={filter === "all"} className="chip" onClick={() => setFilter("all")}>
                Everyone
                <span className="chip__count">{all.length}</span>
              </button>
              {inactiveCount > 0 && (
                <button type="button" role="tab" aria-selected={filter === "inactive"} className="chip" onClick={() => setFilter("inactive")}>
                  Switched off
                  <span className="chip__count">{inactiveCount}</span>
                </button>
              )}
              {filter !== "all" && filter !== "inactive" && (
                <button type="button" role="tab" aria-selected className="chip" onClick={() => setFilter("all")}>
                  {roles.data?.find((r) => r.key === filter)?.name ?? filter}
                  <span className="chip__count">{inFilter.length}</span>
                </button>
              )}
            </div>
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input type="search" placeholder="Name or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search people" />
              </label>
            </div>
          </div>
        )}

        <div className="panel__body">
          {(users.isPending || roles.isPending) && (
            <SkeletonTable
              what="users"
              flush={false}
              cols={[
                { label: "Name", kind: "who" },
                { label: "Role", kind: "control" },
                { label: "Reports to", kind: "control" },
                { label: "Status", kind: "chip" },
                { label: "Joined", kind: "one" },
                managesPerms && { label: "Permissions", kind: "button" },
                { label: "", className: "num", kind: "button" },
              ].filter(Boolean)}
            />
          )}
          {users.isError && <p className="form-error">{users.error.message}</p>}
          {change.isError && (
            <p className="form-error" style={{ marginBottom: 12 }}>
              {change.error.message}
            </p>
          )}
          {ready && shown.length === 0 && (
            <p className="muted" style={{ margin: "8px 0" }}>
              Nobody matches {q ? `"${search.trim()}"` : "that"}.{" "}
              <button
                type="button"
                className="btn btn--compact"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Show everyone
              </button>
            </p>
          )}
          {ready && shown.length > 0 && (
            <div className="table-wrap">
              <table className="table arrive">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Reports to</th>
                    <th>Status</th>
                    <th>Joined</th>
                    {managesPerms && <th>Permissions</th>}
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((u) => {
                    const self = u.id === me.id;
                    const inactive = u.status === "Inactive";
                    const busy = change.isPending && change.variables?.id === u.id;
                    const open = openId === u.id;
                    const counts = overrideCounts(u);
                    return (
                      <Fragment key={u.id}>
                        <tr data-inactive={inactive || undefined}>
                          <td>
                            <span className="table__who">
                              <UserAvatar user={u} size={28} />
                              <span className="cell-2">
                                <strong>
                                  {u.name}
                                  {self && <span className="access-chip access-chip--inline">You</span>}
                                </strong>
                                <span>{u.email}</span>
                              </span>
                            </span>
                          </td>
                          <td>
                            <select
                              className="select"
                              value={u.role}
                              disabled={self || busy || inactive || !managesUsers || (u.role === "admin" && !managesPerms)}
                              title={self ? "You can't change your own role" : undefined}
                              aria-label={`Role for ${u.name}`}
                              onChange={(e) =>
                                change.mutate({
                                  id: u.id,
                                  role: e.target.value,
                                })
                              }
                            >
                              {roles.data.map((r) => (
                                <option key={r.key} value={r.key}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            {/* Admins and managers don't report to anyone here; everyone else picks a manager. */}
                            {u.role === "admin" || u.role === "manager" ? (
                              <span className="muted">—</span>
                            ) : (
                              <select
                                className="select"
                                value={u.reportingToId ?? ""}
                                disabled={busy || inactive || !managesUsers}
                                aria-label={`Manager for ${u.name}`}
                                onChange={(e) =>
                                  change.mutate({
                                    id: u.id,
                                    reportingToId: e.target.value || null,
                                  })
                                }
                              >
                                <option value="">No manager</option>
                                {active
                                  .filter((m) => isManager(m) && m.id !== u.id)
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                {/* Keep a deactivated manager visible rather than showing a blank. */}
                                {u.reportingTo && !active.some((m) => m.id === u.reportingToId) && (
                                  <option value={u.reportingToId}>{u.reportingTo.name} (inactive)</option>
                                )}
                              </select>
                            )}
                          </td>
                          <td>
                            <span className="status-chip" data-tone={inactive ? "bad" : "ok"}>
                              {inactive ? "Inactive" : "Active"}
                            </span>
                          </td>
                          <td className="muted">{new Date(u.createdAt).toLocaleDateString("en-IN")}</td>
                          {managesPerms && (
                            <td>
                              {u.role === "admin" ? (
                                <span className="muted">All</span>
                              ) : self ? (
                                <span className="muted" title="You can't change your own permissions">
                                  —
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--compact perm-btn"
                                  data-open={open || undefined}
                                  aria-expanded={open}
                                  aria-controls={`perm-${u.id}`}
                                  onClick={() => setOpenId(open ? null : u.id)}
                                >
                                  Permissions
                                  {(counts.added > 0 || counts.removed > 0) && (
                                    <span className="perm-btn__count" aria-label={`${counts.added} given, ${counts.removed} taken away`}>
                                      {counts.added > 0 && <span data-effect="grant">+{counts.added}</span>}
                                      {counts.removed > 0 && <span data-effect="revoke">−{counts.removed}</span>}
                                    </span>
                                  )}
                                  <ChevronDown {...ICON} data-chevron />
                                </button>
                              )}
                            </td>
                          )}
                          <td className="num">
                            {!self && managesUsers && (
                              <button
                                type="button"
                                className={inactive ? "btn btn--compact" : "btn btn--compact btn--danger"}
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    !inactive &&
                                    !window.confirm(`Deactivate ${u.name}? They'll be signed out and can't sign in until you turn them back on.`)
                                  )
                                    return;
                                  change.mutate({
                                    id: u.id,
                                    status: inactive ? "Active" : "Inactive",
                                  });
                                }}
                              >
                                {inactive ? "Activate" : "Deactivate"}
                              </button>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="perm-host" id={`perm-${u.id}`}>
                            <td colSpan={managesPerms ? 7 : 6}>
                              <PermissionPanel person={u} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Pager page={page} noun="people" />
      </section>
    </>
  );
}

const EMPTY = {
  name: "",
  email: "",
  password: "",
  role: "employee",
  reportingToId: "",
};

/** Admin creates a sign-in for someone: email + a first password they change later. */
function AddUser({ roles, managers, onDone }) {
  const [form, setForm] = useState(EMPTY);
  const queryClient = useQueryClient();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const create = useMutation({
    mutationFn: () =>
      api("/users", {
        method: "POST",
        body: { ...form, reportingToId: form.reportingToId || null },
      }),
    onSuccess: (created) => {
      queryClient.setQueryData(["users"], (list) => [...(list ?? []), created]);
      setForm(EMPTY);
      onDone();
    },
  });

  const tooShort = form.password.length > 0 && form.password.length < MIN_PASSWORD;

  return (
    <section className="panel" style={{ marginBottom: 20 }}>
      <div className="panel__head panel__head--row">
        <div>
          <h2>Add user</h2>
          <p>They sign in with this email and password, and can change the password in Settings.</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Close" onClick={onDone}>
          <X {...ICON} />
        </button>
      </div>
      <form
        className="form panel__body"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <div className="form-pair">
          <label className="form-field">
            <span>Full name</span>
            <input required value={form.name} onChange={set("name")} autoComplete="off" />
          </label>
          <label className="form-field">
            <span>Work email</span>
            <input required type="email" value={form.email} onChange={set("email")} autoComplete="off" />
          </label>
        </div>
        <div className="form-pair">
          <label className="form-field">
            <span>Role</span>
            <select className="select select--field" value={form.role} onChange={set("role")}>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Reports to (a manager)</span>
            <select
              className="select select--field"
              value={form.reportingToId}
              onChange={set("reportingToId")}
              disabled={form.role === "admin" || form.role === "manager"}
            >
              <option value="">{managers.length ? "No manager" : "No managers yet — give someone the Manager role"}</option>
              {managers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="form-field">
          <span>First password</span>
          <input required type="text" minLength={MIN_PASSWORD} value={form.password} onChange={set("password")} autoComplete="new-password" />
        </label>
        <p className="form-hint">{tooShort ? `At least ${MIN_PASSWORD} characters.` : "Share it with them privately. The manager approves their requests."}</p>
        {create.isError && <p className="form-error">{create.error.message}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onDone}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={create.isPending}>
            {create.isPending ? "Adding…" : "Add user"}
          </button>
        </div>
      </form>
    </section>
  );
}
