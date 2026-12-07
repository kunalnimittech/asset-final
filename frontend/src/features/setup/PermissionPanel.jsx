import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/format";
import { roleLabel } from "../../lib/access";
import { permissionCatalogQuery, userPermissionsQuery } from "../../queries/permissions";
import "./permissions.css";

const ICON = { size: 16, strokeWidth: 1.75 };
const RISK = { low: "Low", medium: "Medium", high: "High" };
const ACTION = {
  granted: "Given",
  revoked: "Taken away",
  reset: "Back to role",
};

/**
 * One person's permissions, grouped: each one on or off, and where that comes
 * from (their role, or a change an admin made for them, maybe until a date).
 */
export function PermissionPanel({ person }) {
  const catalog = useQuery(permissionCatalogQuery);
  const detail = useQuery(userPermissionsQuery(person.id));
  const queryClient = useQueryClient();
  const [until, setUntil] = useState("");

  const done = (data) => {
    queryClient.setQueryData(userPermissionsQuery(person.id).queryKey, data);
    queryClient.invalidateQueries({ queryKey: ["users"] });
  };
  const toggle = useMutation({
    mutationFn: ({ key, on }) =>
      api(`/permissions/users/${person.id}/${key}`, {
        method: "PUT",
        body: { on, until: until || null },
      }),
    onSuccess: done,
  });
  const reset = useMutation({
    mutationFn: () => api(`/permissions/users/${person.id}`, { method: "DELETE" }),
    onSuccess: done,
  });

  if (catalog.isError || detail.isError) return <p className="form-error perm__msg">{(catalog.error ?? detail.error).message}</p>;
  if (!catalog.data || !detail.data) return <p className="muted perm__msg">Loading permissions…</p>;

  const d = detail.data;
  const isAdmin = d.user.role === "admin";
  const byKey = Object.fromEntries(d.overrides.map((o) => [o.permission, o]));
  const groups = [...new Set(catalog.data.permissions.map((p) => p.group))];
  const busyKey = toggle.isPending ? toggle.variables?.key : null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="perm">
      <div className="perm__head">
        <p>
          {isAdmin ? (
            <>Admins always have every permission.</>
          ) : (
            <>
              Ticked by the <strong>{roleLabel(d.user.role)}</strong> role unless marked. Changes apply on their next page.
            </>
          )}
        </p>
        {!isAdmin && (
          <div className="perm__tools">
            <label className="perm__until">
              <span>Changes last until</span>
              <input type="date" className="input input--compact" min={today} value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <button type="button" className="btn btn--compact" disabled={d.overrides.length === 0 || reset.isPending} onClick={() => reset.mutate()}>
              <RotateCcw {...ICON} />
              Back to role
            </button>
          </div>
        )}
      </div>

      {(toggle.isError || reset.isError) && <p className="form-error perm__msg">{(toggle.error ?? reset.error).message}</p>}

      <div className="perm__groups">
        {groups.map((group) => (
          <fieldset key={group} className="perm__group">
            <legend>{group}</legend>
            {catalog.data.permissions
              .filter((p) => p.group === group)
              .map((p) => {
                const on = d.effective.includes(p.key);
                const o = byKey[p.key];
                const adminOnly = catalog.data.adminOnly.includes(p.key);
                const locked = isAdmin || adminOnly;
                return (
                  <label key={p.key} className="perm__row" data-locked={locked || undefined}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={locked || busyKey === p.key || reset.isPending}
                      onChange={(e) => toggle.mutate({ key: p.key, on: e.target.checked })}
                    />
                    <span className="perm__text">
                      <span className="perm__label">
                        {p.label}
                        <span className="perm__risk" data-risk={p.risk}>
                          {RISK[p.risk]}
                        </span>
                      </span>
                      <span className="perm__hint">{p.hint}</span>
                      {o && (
                        <span className="perm__source" data-effect={o.effect}>
                          {o.effect === "grant" ? "Given to them" : "Taken away"}
                          {o.expiresAt && ` until ${formatDate(o.expiresAt)}`}
                          {o.grantedBy && ` · ${o.grantedBy.name}`}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
          </fieldset>
        ))}
      </div>

      {d.log.length > 0 && (
        <details className="perm__log">
          <summary>Recent changes ({d.log.length})</summary>
          <ol>
            {d.log.map((l) => (
              <li key={l.id}>
                <strong>{ACTION[l.action] ?? l.action}</strong> {catalog.data.permissions.find((p) => p.key === l.permission)?.label ?? l.permission}
                {l.expiresAt && ` until ${formatDate(l.expiresAt)}`}
                <span className="muted">
                  {" "}
                  · {formatDateTime(l.at)}
                  {l.by && ` · ${l.by.name}`}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
