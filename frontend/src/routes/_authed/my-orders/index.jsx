import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PackageCheck, Truck } from "lucide-react";
import { guard } from "../../../lib/guard";
import { formatDate, formatINR } from "../../../lib/format";
import { STATUS, STATUS_TONE, myOrdersQuery } from "../../../queries/procurement";
import { StatusChip } from "../../../features/requests/StatusChip";
import { SkeletonList } from "../../../components/Skeleton";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";
import "../../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/my-orders/")({
  beforeLoad: guard("my-orders"),
  loader: ({ context }) => context.queryClient.prefetchQuery(myOrdersQuery()),
  component: MyOrdersPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const TILES = [
  { key: "toAnswer", label: "Waiting on you", hint: "Accept or decline" },
  { key: "toDispatch", label: "To send", hint: "Tell us it has shipped" },
  { key: "onTheWay", label: "On the way", hint: "With the transporter" },
  { key: "delivered", label: "Delivered", hint: "We have counted it" },
  { key: "awaitingPayment", label: "Payment due", hint: "Billed, not yet paid" },
];

function MyOrdersPage() {
  const mine = useQuery(myOrdersQuery());

  if (mine.isPending)
    return (
      <>
        <div className="page-head">
          <h1>My orders</h1>
          <p>The orders placed with you.</p>
        </div>
        <section className="panel">
          <SkeletonList what="your orders" rows={4} trail="chip" />
        </section>
      </>
    );

  if (mine.isError)
    return (
      <section className="panel">
        <div className="panel__body">
          <p className="form-error">{mine.error.message}</p>
        </div>
      </section>
    );

  const { vendor, orders, counts } = mine.data;
  const needsYou = orders.filter((o) => o.status === STATUS.WITH_VENDOR || (o.status === STATUS.ACCEPTED && o.dueCount > 0));
  const rest = orders.filter((o) => !needsYou.includes(o));

  return (
    <>
      <div className="page-head">
        <h1>My orders</h1>
        <p>
          Everything we have ordered from {vendor.company ?? vendor.name}. Accept an order, tell us how it is coming, and follow it until it is received and paid.
        </p>
      </div>

      <div className="vendor-tiles">
        {TILES.map((t) => (
          <div key={t.key} className="vendor-tile" data-live={counts[t.key] > 0 || undefined}>
            <strong>{counts[t.key]}</strong>
            <span>{t.label}</span>
            <small>{t.hint}</small>
          </div>
        ))}
      </div>

      {needsYou.length > 0 && (
        <section className="panel panel--queue">
          <header className="panel__head">
            <h2>
              <Truck {...ICON} />
              Needs you
            </h2>
            <p>These are waiting on an answer or a dispatch from you.</p>
          </header>
          <ul className="queue-list">
            {needsYou.map((o) => (
              <li key={o.id} className="queue-row">
                <span className="cell-2">
                  <strong>{o.poNo}</strong>
                  <span>{o.summary}</span>
                </span>
                <span className="queue-row__who">
                  <strong className="mono-num">{formatINR(o.grandTotal)}</strong>
                  <span>{o.expectedDate ? `wanted by ${formatDate(o.expectedDate)}` : "no date given"}</span>
                </span>
                <StatusChip status={o.status} tone={STATUS_TONE[o.status]} />
                <Link to="/my-orders/$poId" params={{ poId: String(o.id) }} className="btn btn--sm">
                  {o.status === STATUS.WITH_VENDOR ? "Open and answer" : "Add dispatch"}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <header className="panel__head">
          <h2>
            <PackageCheck {...ICON} />
            Everything else
          </h2>
        </header>

        {rest.length === 0 ? (
          <div className="empty">
            <span className="empty__icon">
              <Truck size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing else here</strong>
            <span>Orders you have finished with will stay on this page.</span>
          </div>
        ) : (
          <ul className="queue-list">
            {rest.map((o) => (
              <li key={o.id} className="queue-row">
                <span className="cell-2">
                  <Link to="/my-orders/$poId" params={{ poId: String(o.id) }} className="req-no">
                    {o.poNo}
                  </Link>
                  <span>{o.summary}</span>
                </span>
                <span className="queue-row__who">
                  <strong className="mono-num">{formatINR(o.grandTotal)}</strong>
                  <span>
                    {o.receivedCount}/{o.itemCount} received
                    {o.rejectedCount > 0 ? ` · ${o.rejectedCount} rejected` : ""}
                  </span>
                </span>
                <span className="queue-row__when">
                  {o.payment ? (o.payment.status === "Paid" ? `Paid ${formatDate(o.payment.paidOn)}` : `Bill ${o.payment.status.toLowerCase()}`) : "Not billed yet"}
                </span>
                <StatusChip status={o.status} tone={STATUS_TONE[o.status]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
