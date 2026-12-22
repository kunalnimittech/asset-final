import { Fragment, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Store, Truck, UserPlus } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { api } from "../../lib/api";
import { PAYMENT_TERMS, SUPPLIES, SUPPLIES_LABEL, vendorsQuery } from "../../queries/procurement";
import { SkeletonTable } from "../../components/Skeleton";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";
import "../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/vendors")({
  beforeLoad: guard("vendors"),
  loader: ({ context }) => context.queryClient.prefetchQuery(vendorsQuery()),
  component: VendorsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const BLANK = {
  name: "",
  company: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  gstin: "",
  pan: "",
  supplies: "both",
  paymentTerms: "On delivery",
  leadTimeDays: "7",
  warrantyMonths: "12",
  notes: "",
};

function VendorsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const vendors = useQuery(vendorsQuery());
  const manages = can(user, "vendors.manage");

  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState("");
  const [portalFor, setPortalFor] = useState(null);
  const [portalEmail, setPortalEmail] = useState("");

  const all = useMemo(() => vendors.data ?? [], [vendors.data]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((v) => `${v.vendorNo} ${v.name} ${v.company ?? ""} ${v.gstin ?? ""} ${v.city ?? ""}`.toLowerCase().includes(q));
  }, [all, search]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["vendors"] });
    queryClient.invalidateQueries({ queryKey: ["procurement"] });
  };

  const create = useMutation({
    mutationFn: (body) => api("/vendors", { method: "POST", body }),
    onSuccess: () => {
      refresh();
      setAdding(false);
      setForm(BLANK);
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  const portal = useMutation({
    mutationFn: ({ id, body }) => api(`/vendors/${id}/portal`, { method: "POST", body }),
    onSuccess: () => {
      refresh();
      setPortalFor(null);
      setPortalEmail("");
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }) => api(`/vendors/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: refresh,
    onError: (err) => setError(err.message),
  });

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
    create.mutate({ ...body, leadTimeDays: Number(form.leadTimeDays), warrantyMonths: Number(form.warrantyMonths) });
  };

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Vendors</h1>
          <p>
            Who we buy from. Their state and GST number decide the tax on an order; their warranty is stamped onto every asset we receive from them. Switch a
            vendor’s portal on and they fill their own dispatches instead of us doing it over the phone.
          </p>
        </div>
        {manages && (
          <button type="button" className="btn" data-open={adding || undefined} onClick={() => setAdding((v) => !v)}>
            <Plus {...ICON} />
            Add a vendor
          </button>
        )}
      </div>

      {adding && (
        <form className="panel panel--act" onSubmit={submit}>
          <header className="panel__head">
            <h2>New vendor</h2>
            <p>Only a name and a phone number are needed. Everything else can wait.</p>
          </header>
          <div className="panel__body dispatch-form">
            <div className="dispatch-form__grid">
              <label className="form-field">
                <span>Name</span>
                <input type="text" required maxLength={120} value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Company</span>
                <input type="text" maxLength={120} value={form.company} onChange={(e) => set({ company: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Phone</span>
                <input type="tel" required maxLength={20} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Email</span>
                <input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
              </label>
              <label className="form-field">
                <span>City</span>
                <input type="text" maxLength={120} value={form.city} onChange={(e) => set({ city: e.target.value })} />
              </label>
              <label className="form-field">
                <span>State</span>
                <input type="text" maxLength={120} value={form.state} onChange={(e) => set({ state: e.target.value })} placeholder="Decides CGST+SGST or IGST" />
              </label>
              <label className="form-field">
                <span>GSTIN</span>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) => set({ gstin: e.target.value.toUpperCase() })}
                  placeholder="Blank if they aren’t registered"
                />
              </label>
              <label className="form-field">
                <span>PAN</span>
                <input type="text" maxLength={10} value={form.pan} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} />
              </label>
              <label className="form-field">
                <span>What they supply</span>
                <select className="select select--field" value={form.supplies} onChange={(e) => set({ supplies: e.target.value })}>
                  {SUPPLIES.map((s) => (
                    <option key={s} value={s}>
                      {SUPPLIES_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Payment terms</span>
                <select className="select select--field" value={form.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })}>
                  {PAYMENT_TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Usual lead time (days)</span>
                <input type="number" min="0" max="365" value={form.leadTimeDays} onChange={(e) => set({ leadTimeDays: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Warranty (months)</span>
                <input type="number" min="0" max="120" value={form.warrantyMonths} onChange={(e) => set({ warrantyMonths: e.target.value })} />
              </label>
            </div>
            <label className="form-field">
              <span>Address</span>
              <textarea rows={2} maxLength={1000} value={form.address} onChange={(e) => set({ address: e.target.value })} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn" disabled={create.isPending}>
              <Store {...ICON} />
              {create.isPending ? "Saving…" : "Add the vendor"}
            </button>
          </div>
        </form>
      )}

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input type="search" placeholder="Name, company, GSTIN, city" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search vendors" />
              </label>
            </div>
          </div>
        )}

        {vendors.isPending && (
          <SkeletonTable
            what="vendors"
            rows={4}
            cols={[
              { label: "Vendor", kind: "two" },
              { label: "GST", kind: "two" },
              { label: "Terms", kind: "two" },
              { label: "Orders", className: "num fit", kind: "num" },
              { label: "Portal", className: "fit", kind: "chip" },
              manages && { label: "", className: "num fit", kind: "button" },
            ].filter(Boolean)}
          />
        )}
        {vendors.isError && (
          <div className="panel__body">
            <p className="form-error">{vendors.error.message}</p>
          </div>
        )}

        {vendors.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Store size={20} strokeWidth={1.75} />
            </span>
            <strong>No vendors yet</strong>
            <span>Add the first one and you can raise an order against them.</span>
          </div>
        )}

        {shown.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--rows table--wrapsub arrive">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>GST</th>
                  <th>Terms</th>
                  <th className="num fit">Orders</th>
                  <th className="fit">Portal</th>
                  {manages && <th className="num fit" aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {shown.map((v) => (
                  <Fragment key={v.id}>
                    <tr data-inactive={v.status !== "Active" || undefined}>
                      <td>
                        <span className="item-cell">
                          {v.portalEnabled ? <Truck {...ICON} className="item-cell__icon" /> : <Store {...ICON} className="item-cell__icon" />}
                          <span className="cell-2">
                            <strong>{v.company ?? v.name}</strong>
                            <span>
                              {v.vendorNo} · {v.phone}
                              {v.city ? ` · ${v.city}` : ""}
                              {v.state ? `, ${v.state}` : ""}
                            </span>
                          </span>
                        </span>
                      </td>

                      <td>
                        <span className="cell-2">
                          <strong>{v.gstin ?? "No GSTIN"}</strong>
                          <span>{v.gstin ? SUPPLIES_LABEL[v.supplies] : "Orders carry no GST"}</span>
                        </span>
                      </td>

                      <td>
                        <span className="cell-2">
                          <strong>{v.paymentTerms}</strong>
                          <span>
                            {v.leadTimeDays} day lead · {v.warrantyMonths} mo warranty
                          </span>
                        </span>
                      </td>

                      <td className="num fit muted">{v.orders}</td>

                      <td className="fit">
                        <span className="status-chip" data-tone={v.portalEnabled ? "ok" : undefined}>
                          {v.portalEnabled ? "Portal on" : "Phone only"}
                        </span>
                      </td>

                      {manages && (
                        <td className="num fit">
                          <span className="vendor-row__acts">
                            {v.portalEnabled ? (
                              <button type="button" className="btn btn--compact" onClick={() => portal.mutate({ id: v.id, body: { enabled: false } })}>
                                Switch portal off
                              </button>
                            ) : (
                              <button type="button" className="btn btn--compact" onClick={() => setPortalFor(portalFor === v.id ? null : v.id)}>
                                <UserPlus size={14} strokeWidth={2} />
                                Give them a login
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn--compact"
                              onClick={() => setStatus.mutate({ id: v.id, status: v.status === "Active" ? "Inactive" : "Active" })}
                            >
                              {v.status === "Active" ? "Switch off" : "Switch on"}
                            </button>
                          </span>
                        </td>
                      )}
                    </tr>

                    {portalFor === v.id && (
                      <tr className="vendor-row__portal-host">
                        <td colSpan={manages ? 6 : 5}>
                          <div className="vendor-row__portal-form">
                            <label className="form-field">
                              <span>The email they sign in with</span>
                              <input
                                type="email"
                                value={portalEmail}
                                onChange={(e) => setPortalEmail(e.target.value)}
                                placeholder="They need an account with the Vendor role first"
                              />
                              <small className="form-hint--after">
                                Add the person under Setup → Users with the Vendor role, so they set their own password. Then switch the portal on here.
                              </small>
                            </label>
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => portal.mutate({ id: v.id, body: { enabled: true, email: portalEmail } })}
                              disabled={portal.isPending}
                            >
                              {portal.isPending ? "Linking…" : "Switch the portal on"}
                            </button>
                            {error && <p className="form-error">{error}</p>}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
