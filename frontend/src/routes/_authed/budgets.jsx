import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IndianRupee, Plus, Wallet } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { api } from "../../lib/api";
import { formatINR, formatDate } from "../../lib/format";
import { productsQuery } from "../../queries/requests";
import { budgetsQuery } from "../../queries/procurement";
import { SkeletonList } from "../../components/Skeleton";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";
import "../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/budgets")({
  beforeLoad: guard("budgets"),
  loader: ({ context }) => context.queryClient.prefetchQuery(budgetsQuery()),
  component: BudgetsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const fy = (() => {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${start}-04-01`, to: `${start + 1}-03-31`, label: `${start}-${String(start + 1).slice(2)}` };
})();

function BudgetsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const budgets = useQuery(budgetsQuery());
  const manages = can(user, "budget.manage");
  const products = useQuery({ ...productsQuery(), enabled: manages });

  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", allocated: "", categoryId: "", periodFrom: fy.from, periodTo: fy.to, notes: "" });

  const categories = useMemo(() => {
    const seen = new Map();
    for (const p of products.data ?? []) if (p.category?.id && !seen.has(p.category.id)) seen.set(p.category.id, p.category);
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [products.data]);

  const rows = budgets.data ?? [];
  const live = rows.filter((b) => b.status === "Active");

  const pot = useMemo(() => {
    const add = (k) => live.reduce((sum, b) => sum + Number(b[k] ?? 0), 0);
    return { allocated: add("allocated"), used: add("used"), left: add("left") };
  }, [live]);

  const create = useMutation({
    mutationFn: (body) => api("/budgets", { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      setAdding(false);
      setForm({ name: "", allocated: "", categoryId: "", periodFrom: fy.from, periodTo: fy.to, notes: "" });
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  const close = useMutation({
    mutationFn: ({ id, status }) => api(`/budgets/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budgets"] }),
    onError: (err) => setError(err.message),
  });

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    setError("");
    create.mutate({
      name: form.name,
      allocated: Number(form.allocated),
      categoryId: form.categoryId || null,
      periodFrom: form.periodFrom,
      periodTo: form.periodTo,
      notes: form.notes || undefined,
    });
  };

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Budgets</h1>
          <p>
            What we have set aside to buy with. Nothing is deducted by hand — every rupee here is counted back from the orders themselves, so an order that gets
            cancelled gives its money back on its own.
          </p>
        </div>
        {manages && (
          <button type="button" className="btn" data-open={adding || undefined} onClick={() => setAdding((v) => !v)}>
            <Plus {...ICON} />
            Set aside money
          </button>
        )}
      </div>

      {live.length > 0 && (
        <section className="vendor-tiles">
          <article className="vendor-tile">
            <span>Set aside this year</span>
            <strong className="mono-num">{formatINR(pot.allocated)}</strong>
            <span>
              across {live.length} {live.length === 1 ? "budget" : "budgets"}
            </span>
          </article>
          <article className="vendor-tile">
            <span>Committed and spent</span>
            <strong className="mono-num">{formatINR(pot.used)}</strong>
            <span>on approved orders</span>
          </article>
          <article className="vendor-tile" data-live={pot.left > 0 || undefined}>
            <span>Still free</span>
            <strong className="mono-num">{formatINR(pot.left)}</strong>
            <span>{pot.left < 0 ? "overspent" : "left to spend"}</span>
          </article>
        </section>
      )}

      {adding && (
        <form className="panel panel--act" onSubmit={submit}>
          <header className="panel__head">
            <h2>A new budget</h2>
            <p>Leave the category blank and it covers anything. Pick one and it only covers orders for that kind of thing.</p>
          </header>
          <div className="panel__body dispatch-form">
            <div className="dispatch-form__grid">
              <label className="form-field">
                <span>What to call it</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => set({ name: e.target.value })}
                  placeholder={`IT capex ${fy.label}`}
                />
              </label>
              <label className="form-field">
                <span>Amount (₹)</span>
                <input type="number" required min="1" step="1" value={form.allocated} onChange={(e) => set({ allocated: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Covers</span>
                <select className="select select--field" value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                  <option value="">Anything we buy</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>From</span>
                <input type="date" value={form.periodFrom} onChange={(e) => set({ periodFrom: e.target.value })} />
              </label>
              <label className="form-field">
                <span>To</span>
                <input type="date" value={form.periodTo} onChange={(e) => set({ periodTo: e.target.value })} />
              </label>
            </div>
            <label className="form-field">
              <span>Notes</span>
              <textarea rows={2} maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn" disabled={create.isPending}>
              <IndianRupee {...ICON} />
              {create.isPending ? "Saving…" : "Set it aside"}
            </button>
          </div>
        </form>
      )}

      <section className="panel">
        {budgets.isPending && <SkeletonList what="budgets" rows={3} lead trail="chip" />}
        {budgets.isError && (
          <div className="panel__body">
            <p className="form-error">{budgets.error.message}</p>
          </div>
        )}

        {budgets.data && rows.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Wallet size={20} strokeWidth={1.75} />
            </span>
            <strong>No budgets yet</strong>
            <span>An order can’t be approved without one, so set the first one aside.</span>
          </div>
        )}

        {rows.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--rows table--wrapsub arrive">
              <thead>
                <tr>
                  <th>Budget</th>
                  <th className="budget-col-meter">Used</th>
                  <th className="num fit">On order</th>
                  <th className="num fit">Closed out</th>
                  <th className="num fit">Orders</th>
                  <th className="num fit" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const allocated = Number(b.allocated) || 0;
                  const pct = allocated > 0 ? Math.min(100, Math.round((Number(b.used) / allocated) * 100)) : 0;
                  return (
                    <tr key={b.id} data-inactive={b.status !== "Active" || undefined}>
                      <td>
                        <span className="item-cell">
                          <Wallet {...ICON} className="item-cell__icon" />
                          <span className="cell-2">
                            <strong>{b.name}</strong>
                            <span>
                              {b.fyLabel} · {formatDate(b.periodFrom)} to {formatDate(b.periodTo)} · {b.category ? b.category.name : "anything we buy"}
                            </span>
                          </span>
                        </span>
                      </td>

                      <td className="budget-col-meter">
                        <span className="budget-row__meter">
                          <span className="budget-meter" data-over={b.overspent || undefined}>
                            <span className="budget-meter__fill" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="budget-row__meterText">
                            <span>
                              {formatINR(b.used)} of {formatINR(b.allocated)} used
                            </span>
                            <strong className={b.overspent ? "is-over" : undefined}>
                              {b.overspent ? `${formatINR(-Number(b.left))} over` : `${formatINR(b.left)} left`}
                            </strong>
                          </span>
                        </span>
                      </td>

                      <td className="num fit mono-num">{formatINR(b.committed)}</td>
                      <td className="num fit mono-num">{formatINR(b.spent)}</td>
                      <td className="num fit muted">{b.orders}</td>

                      <td className="num fit">
                        <span className="vendor-row__acts">
                          <Link to="/procurements" className="btn btn--compact">
                            See the orders
                          </Link>
                          {manages && (
                            <button
                              type="button"
                              className="btn btn--compact"
                              onClick={() => close.mutate({ id: b.id, status: b.status === "Active" ? "Closed" : "Active" })}
                            >
                              {b.status === "Active" ? "Close it" : "Reopen it"}
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
