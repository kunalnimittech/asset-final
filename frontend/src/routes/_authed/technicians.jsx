import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, Plus, Wrench, X } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { api } from "../../lib/api";
import { KINDS, KIND_LABEL, techniciansQuery } from "../../queries/technicians";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { SkeletonTable } from "../../components/Skeleton";
import "../../features/requests/requests.css";
import "../../features/complaints/complaints.css";

export const Route = createFileRoute("/_authed/technicians")({
  beforeLoad: guard("technicians"),
  loader: ({ context }) => context.queryClient.prefetchQuery(techniciansQuery),
  component: TechniciansPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const EMPTY = { name: "", kind: "company", brand: "", company: "", phone: "", email: "", address: "", notes: "" };
const TABS = [{ id: "all", label: "Everyone" }, ...KINDS.map((k) => ({ id: k.id, label: k.label }))];

/** The phone book of people who fix things: brand service, centres and shops. */
function TechniciansPage() {
  const { user } = Route.useRouteContext();
  const technicians = useQuery(techniciansQuery);
  const [tab, setTab] = useState("all");
  const [editing, setEditing] = useState(null); // a technician, {} for a new one, or null
  const mayEdit = can(user, "technicians.manage");

  const all = technicians.data ?? [];
  const shown = tab === "all" ? all : all.filter((t) => t.kind === tab);
  const page = usePage(shown, { reset: tab });

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Technicians</h1>
          <p>Who to call when something breaks. The brand's own service is used while an item is under warranty; after that it goes to a centre or a shop.</p>
        </div>
        {mayEdit && !editing && (
          <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>
            <Plus {...ICON} />
            Add technician
          </button>
        )}
      </div>

      {editing && <TechnicianForm technician={editing} onDone={() => setEditing(null)} />}

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Kind">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="chip" onClick={() => setTab(t.id)}>
                  {t.label}
                  <span className="chip__count">{t.id === "all" ? all.length : all.filter((x) => x.kind === t.id).length}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {technicians.isPending && (
          <SkeletonTable
            what="technicians"
            cols={[
              { label: "Name", kind: "two" },
              { label: "Kind", kind: "chip" },
              { label: "Phone", kind: "one" },
              { label: "Jobs", className: "num fit", kind: "num" },
              { label: "Status", className: "fit", kind: "chip" },
              mayEdit && { label: "", className: "num fit", kind: "button" },
            ].filter(Boolean)}
          />
        )}
        {technicians.isError && (
          <div className="panel__body">
            <p className="form-error">{technicians.error.message}</p>
          </div>
        )}
        {technicians.data && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Wrench size={20} strokeWidth={1.75} />
            </span>
            <strong>{all.length === 0 ? "Nobody on the list yet" : "None of this kind"}</strong>
            <span>
              {all.length === 0
                ? "Add the people you call when a laptop breaks, with their phone numbers."
                : "Add one, or look at the other tabs."}
            </span>
          </div>
        )}

        {shown.length > 0 && (
          <>
            <div className="table-wrap table-wrap--flush">
              <table className="table table--rows arrive">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Kind</th>
                    <th>Phone</th>
                    <th className="num fit">Jobs</th>
                    <th className="fit">Status</th>
                    {mayEdit && <th className="num fit" aria-label="Actions" />}
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((t) => (
                    <tr key={t.id} data-inactive={t.status === "Inactive" || undefined}>
                      <td>
                        <span className="cell-2">
                          <strong>{t.name}</strong>
                          <span>{[t.company, t.brand].filter(Boolean).join(" · ") || "—"}</span>
                        </span>
                      </td>
                      <td>
                        <span className="status-chip" data-tone={t.kind === "company" ? "ok" : t.kind === "official" ? "busy" : undefined}>
                          {KIND_LABEL[t.kind]}
                        </span>
                      </td>
                      <td>
                        <a className="rep__call" href={`tel:${t.phone.replace(/\s/g, "")}`}>
                          <Phone {...ICON} />
                          {t.phone}
                        </a>
                      </td>
                      <td className="num fit muted">{t.jobs}</td>
                      <td className="fit">
                        <span className="status-chip" data-tone={t.status === "Active" ? "ok" : "bad"}>
                          {t.status}
                        </span>
                      </td>
                      {mayEdit && (
                        <td className="num fit">
                          <button type="button" className="btn btn--compact" onClick={() => setEditing(t)}>
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} noun="technicians" />
          </>
        )}
      </section>
    </>
  );
}

/** Add someone, or change their details. Brand only matters for brand service. */
function TechnicianForm({ technician, onDone }) {
  const existing = Boolean(technician.id);
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(technician).map(([k, v]) => [k, v ?? ""])) });
  const queryClient = useQueryClient();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const done = () => {
    queryClient.invalidateQueries({ queryKey: ["technicians"] });
    onDone();
  };

  const save = useMutation({
    mutationFn: () =>
      api(existing ? `/technicians/${technician.id}` : "/technicians", {
        method: existing ? "PATCH" : "POST",
        body: { ...form, brand: form.kind === "company" ? form.brand : "" },
      }),
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => api(`/technicians/${technician.id}`, { method: "DELETE" }), onSuccess: done });

  return (
    <section className="panel" style={{ marginBottom: 20 }}>
      <div className="panel__head panel__head--row">
        <div>
          <h2>{existing ? form.name || "Technician" : "Add technician"}</h2>
          <p>{KINDS.find((k) => k.id === form.kind)?.hint}</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Close" onClick={onDone}>
          <X {...ICON} />
        </button>
      </div>
      <form
        className="form panel__body rep"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Kind">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={form.kind === k.id}
              aria-selected={form.kind === k.id}
              onClick={() => setForm((f) => ({ ...f, kind: k.id }))}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="form-pair">
          <label className="form-field">
            <span>Name</span>
            <input required value={form.name} onChange={set("name")} autoComplete="off" />
          </label>
          <label className="form-field">
            <span>Phone</span>
            <input required value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="off" placeholder="98100 00000" />
          </label>
        </div>
        <div className="form-pair">
          <label className="form-field">
            <span>{form.kind === "company" ? "Brand they service" : "Shop or company"}</span>
            <input
              value={form.kind === "company" ? form.brand : form.company}
              onChange={set(form.kind === "company" ? "brand" : "company")}
              autoComplete="off"
              placeholder={form.kind === "company" ? "Dell" : "CompuCare"}
            />
          </label>
          <label className="form-field">
            <span>Email (optional)</span>
            <input type="email" value={form.email} onChange={set("email")} autoComplete="off" />
          </label>
        </div>
        {form.kind === "company" && (
          <label className="form-field">
            <span>Service company (optional)</span>
            <input value={form.company} onChange={set("company")} autoComplete="off" placeholder="Dell India Service" />
          </label>
        )}
        <label className="form-field">
          <span>Address or notes (optional)</span>
          <input value={form.notes} onChange={set("notes")} autoComplete="off" placeholder="Opens 10–7, closed Sunday" />
        </label>

        {existing && (
          <label className="form-field">
            <span>Status</span>
            <select className="select select--field" value={form.status} onChange={set("status")}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </label>
        )}

        {(save.isError || remove.isError) && <p className="form-error">{(save.error ?? remove.error).message}</p>}
        <div className="form-actions">
          {existing && (
            <button
              type="button"
              className="btn btn--danger"
              disabled={remove.isPending}
              onClick={() => window.confirm(`Remove ${form.name} from the list?`) && remove.mutate()}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onDone}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : existing ? "Save" : "Add technician"}
          </button>
        </div>
      </form>
    </section>
  );
}
