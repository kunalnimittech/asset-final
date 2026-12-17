import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, ShoppingCart, Store, Truck } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { formatDate, formatINR } from "../../../lib/format";
import { LIVE, STATUS, STATUS_TONE, TAX_MODE_SHORT, ordersQuery } from "../../../queries/procurement";
import { StatusChip } from "../../../features/requests/StatusChip";
import { Pager } from "../../../components/Pager";
import { SkeletonTable } from "../../../components/Skeleton";
import { usePage } from "../../../lib/use-page";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";
import "../../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/procurements/")({
  beforeLoad: guard("procurements"),
  loader: ({ context }) => context.queryClient.prefetchQuery(ordersQuery()),
  component: OrdersPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const STATES = [
  { id: "live", label: "Open", test: (o) => LIVE.includes(o.status) },
  { id: "approval", label: "Awaiting approval", test: (o) => o.status === STATUS.AWAITING },
  { id: "vendor", label: "With the vendor", test: (o) => [STATUS.WITH_VENDOR, STATUS.ACCEPTED, STATUS.DISPATCHED].includes(o.status) },
  { id: "due", label: "To receive", test: (o) => [STATUS.DISPATCHED, STATUS.PARTLY, STATUS.ACCEPTED].includes(o.status) },
  { id: "all", label: "All", test: () => true },
];

function OrdersPage() {
  const { user } = Route.useRouteContext();
  const orders = useQuery(ordersQuery());
  const raises = can(user, "po.create");
  const approves = can(user, "po.approve");

  const [state, setState] = useState("live");
  const [search, setSearch] = useState("");

  const all = useMemo(() => orders.data ?? [], [orders.data]);
  const counts = Object.fromEntries(STATES.map((s) => [s.id, all.filter(s.test).length]));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = STATES.find((s) => s.id === state).test;
    return all.filter((o) => {
      if (!test(o)) return false;
      if (!q) return true;
      return `${o.poNo} ${o.vendor.name} ${o.vendor.company ?? ""} ${o.summary}`.toLowerCase().includes(q);
    });
  }, [all, state, search]);
  const page = usePage(shown, { reset: `${state}|${search}` });

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Purchase orders</h1>
          <p>
            {raises
              ? "What we have ordered, who it went to, and how much of it has actually arrived. Start one from the buy list so it stays joined to the requests waiting on it."
              : approves
                ? "Orders waiting for you to approve against a budget. Nothing reaches a vendor until you do."
                : "What we have ordered and where each one has reached."}
          </p>
        </div>
        {raises && (
          <Link to="/buy-list" className="btn">
            <ShoppingCart {...ICON} />
            New order
          </Link>
        )}
      </div>

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter orders">
              {STATES.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={state === s.id} className="chip" onClick={() => setState(s.id)}>
                  {s.label}
                  <span className="chip__count">{counts[s.id]}</span>
                </button>
              ))}
            </div>
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input
                  type="search"
                  placeholder="Order no., vendor, product"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search orders"
                />
              </label>
            </div>
          </div>
        )}

        {orders.isPending && (
          <SkeletonTable
            what="orders"
            className="table table--rows table--orders"
            cols={[
              { label: "Order", className: "fit", kind: "two" },
              { label: "Vendor", kind: "two" },
              { label: "What", kind: "two" },
              { label: "In", className: "fit num", kind: "line" },
              { label: "Total", className: "fit num", kind: "line" },
              { label: "Status", className: "fit", kind: "chip" },
            ]}
          />
        )}
        {orders.isError && (
          <div className="panel__body">
            <p className="form-error">{orders.error.message}</p>
          </div>
        )}

        {orders.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <ShoppingCart size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing ordered yet</strong>
            <span>
              {raises ? (
                <>
                  The <Link to="/buy-list">buy list</Link> gathers what people are waiting on and what is running low. Pick from it and the order writes itself.
                </>
              ) : (
                "No purchase orders have been raised."
              )}
            </span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No orders match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <>
            <OrderTable rows={page.rows} />
            <Pager page={page} noun="orders" />
          </>
        )}
      </section>
    </>
  );
}

function OrderTable({ rows }) {
  const navigate = useNavigate();
  const open = (o) => navigate({ to: "/procurements/$poId", params: { poId: String(o.id) } });
  return (
    <div className="table-wrap table-wrap--flush">
      <table className="table table--rows table--orders arrive">
        <thead>
          <tr>
            <th className="fit">Order</th>
            <th>Vendor</th>
            <th>What</th>
            <th className="fit num">In</th>
            <th className="fit num">Total</th>
            <th className="fit">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.id} onClick={() => open(o)}>
              <td className="fit">
                <span className="cell-2">
                  <Link to="/procurements/$poId" params={{ poId: String(o.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                    {o.poNo}
                  </Link>
                  <span>{formatDate(o.createdAt)}</span>
                </span>
              </td>
              <td>
                <span className="item-cell">
                  {o.vendor.portalEnabled ? <Truck {...ICON} className="item-cell__icon" /> : <Store {...ICON} className="item-cell__icon" />}
                  <span className="cell-2">
                    <strong className="cell-items__text">{o.vendor.company ?? o.vendor.name}</strong>
                    <span>{o.vendor.portalEnabled ? "Fills their own dispatches" : "Not on the portal"}</span>
                  </span>
                </span>
              </td>
              <td className="cell-items">
                <span className="cell-2">
                  <strong className="cell-items__text">{o.summary}</strong>
                  <span>
                    {o.budget ? o.budget.name : "No budget yet"}
                    {o.expectedDate ? ` · wanted ${formatDate(o.expectedDate)}` : ""}
                  </span>
                </span>
              </td>
              <td className="fit num">
                <span className="cell-2 cell-2--right">
                  <strong className="mono-num">
                    {o.receivedCount}/{o.itemCount}
                  </strong>
                  <span>received</span>
                </span>
              </td>
              <td className="fit num">
                <span className="cell-2 cell-2--right">
                  <strong className="mono-num">{formatINR(o.grandTotal)}</strong>
                  <span>{TAX_MODE_SHORT[o.taxMode]}</span>
                </span>
              </td>
              <td className="fit">
                <StatusChip status={o.status} tone={STATUS_TONE[o.status]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
