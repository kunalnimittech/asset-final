import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Paperclip, ReceiptIndianRupee, Search, Store, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { formatDate, formatINR } from "../../../lib/format";
import { billQueueQuery, billsQuery, LIVE, STATUS_TONE, TAX_MODE_SHORT } from "../../../queries/bills";
import { ROUTE_LABEL } from "../../../queries/work-orders";
import { StatusChip } from "../../../features/requests/StatusChip";
import { Pager } from "../../../components/Pager";
import { SkeletonTable } from "../../../components/Skeleton";
import { usePage } from "../../../lib/use-page";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";

export const Route = createFileRoute("/_authed/bills/")({
  beforeLoad: guard("bills"),
  loader: ({ context }) => Promise.all([context.queryClient.prefetchQuery(billsQuery()), context.queryClient.prefetchQuery(billQueueQuery())]),
  component: BillsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const STATES = [
  { id: "live", label: "Open", test: (b) => LIVE.includes(b.status) },
  { id: "approval", label: "Awaiting approval", test: (b) => b.status === "Awaiting approval" },
  { id: "paid", label: "Paid", test: (b) => b.status === "Paid" },
  { id: "all", label: "All", test: () => true },
];

/** Who the bill is from. */
const PartyIcon = ({ kind, ...rest }) => (kind === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />);

function BillsPage() {
  const { user } = Route.useRouteContext();
  const bills = useQuery(billsQuery());
  const queue = useQuery(billQueueQuery());
  const keeps = can(user, "bills.manage");
  const approves = can(user, "bills.approve");

  const [state, setState] = useState("live");
  const [search, setSearch] = useState("");

  const all = useMemo(() => bills.data ?? [], [bills.data]);
  const counts = Object.fromEntries(STATES.map((s) => [s.id, all.filter(s.test).length]));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = STATES.find((s) => s.id === state).test;
    return all.filter((b) => {
      if (!test(b)) return false;
      if (!q) return true;
      return `${b.billNo} ${b.partyName} ${b.vendorInvoiceNo ?? ""} ${b.workOrder?.workOrderNo ?? ""} ${b.asset?.assetNo ?? ""}`.toLowerCase().includes(q);
    });
  }, [all, state, search]);
  const page = usePage(shown, { reset: `${state}|${search}` });

  const waiting = queue.data ?? [];

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Bills</h1>
          <p>
            {keeps
              ? "What the people who fixed things charged us. Enter their invoice, attach the copy, send it for approval, then record the payment."
              : approves
                ? "Bills the accountant has sent you to approve. Nothing is paid until you sign it off."
                : "What repairs have cost, and what has been paid."}
          </p>
        </div>
        {keeps && (
          <Link to="/bills/new" className="btn">
            <ReceiptIndianRupee {...ICON} />
            New bill
          </Link>
        )}
      </div>

      {waiting.length > 0 && (
        <section className="panel panel--queue">
          <header className="panel__head">
            <h2>
              <Wrench {...ICON} />
              Waiting to be billed
              <span className="chip__count">{waiting.length}</span>
            </h2>
            <p>Finished jobs an admin sent to accounts. Nobody has raised a bill against these yet.</p>
          </header>
          <ul className="queue-list">
            {waiting.map((job) => (
              <li key={job.id} className="queue-row">
                <span className="item-cell">
                  <PartyIcon kind={job.repairContact?.kind} {...ICON} className="item-cell__icon" />
                  <span className="cell-2">
                    <strong>{job.title}</strong>
                    <span>
                      {job.workOrderNo} · {job.itemLabel} · {ROUTE_LABEL[job.route]}
                    </span>
                  </span>
                </span>
                <span className="queue-row__who">
                  <strong>{job.repairContact?.company ?? job.repairContact?.name ?? "—"}</strong>
                  <span>{job.repairContact?.gstin ? `GSTIN ${job.repairContact.gstin}` : "No GSTIN on file"}</span>
                </span>
                <span className="queue-row__when">Sent {formatDate(job.sentToAccountsAt)}</span>
                {keeps ? (
                  <Link to="/bills/new" search={{ workOrder: job.id }} className="btn btn--sm">
                    Raise bill
                  </Link>
                ) : (
                  <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(job.id) }} className="btn btn--sm btn--ghost">
                    Open job
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter bills">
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
                  placeholder="Bill no., who it's from, their invoice no."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search bills"
                />
              </label>
            </div>
          </div>
        )}

        {bills.isPending && (
          <SkeletonTable
            what="bills"
            className="table table--rows table--bills"
            cols={[
              { label: "Bill", className: "fit", kind: "two" },
              { label: "From", kind: "two" },
              { label: "For", kind: "two" },
              { label: "Total", className: "fit num", kind: "line" },
              { label: "Status", className: "fit", kind: "chip" },
            ]}
          />
        )}
        {bills.isError && (
          <div className="panel__body">
            <p className="form-error">{bills.error.message}</p>
          </div>
        )}

        {bills.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <ReceiptIndianRupee size={20} strokeWidth={1.75} />
            </span>
            <strong>No bills yet</strong>
            <span>
              {keeps
                ? "When an admin sends a finished job to accounts it shows up above, ready to bill."
                : "Nothing has been billed for a repair yet."}
            </span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No bills match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <>
            <BillTable rows={page.rows} />
            <Pager page={page} noun="bills" />
          </>
        )}
      </section>
    </>
  );
}

function BillTable({ rows }) {
  const navigate = useNavigate();
  const open = (b) => navigate({ to: "/bills/$billId", params: { billId: String(b.id) } });
  return (
    <div className="table-wrap table-wrap--flush">
      <table className="table table--rows table--bills arrive">
        <thead>
          <tr>
            <th className="fit">Bill</th>
            <th>From</th>
            <th>For</th>
            <th className="fit num">Total</th>
            <th className="fit">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id} onClick={() => open(b)}>
              <td className="fit">
                <span className="cell-2">
                  <Link to="/bills/$billId" params={{ billId: String(b.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                    {b.billNo}
                  </Link>
                  <span>
                    {formatDate(b.createdAt)}
                    {b.attachments > 0 && (
                      <span className="bill-clip" title={`${b.attachments} invoice ${b.attachments === 1 ? "copy" : "copies"}`}>
                        <Paperclip size={12} strokeWidth={2} />
                        {b.attachments}
                      </span>
                    )}
                  </span>
                </span>
              </td>
              <td>
                <span className="item-cell">
                  <PartyIcon kind={b.partyKind} {...ICON} className="item-cell__icon" />
                  <span className="cell-2">
                    <strong className="cell-items__text">{b.partyName}</strong>
                    <span>{b.vendorInvoiceNo ? `Their invoice ${b.vendorInvoiceNo}` : "No invoice number"}</span>
                  </span>
                </span>
              </td>
              <td className="cell-items">
                <span className="cell-2">
                  <strong className="cell-items__text">{b.workOrder?.title ?? "No work order"}</strong>
                  <span>
                    {b.asset ? `${b.asset.assetNo} · ${b.asset.product.brand} ${b.asset.product.productName}` : ROUTE_LABEL[b.route]}
                  </span>
                </span>
              </td>
              <td className="fit num">
                <span className="cell-2 cell-2--right">
                  <strong className="mono-num">{formatINR(b.grandTotal)}</strong>
                  <span>{TAX_MODE_SHORT[b.taxMode]}</span>
                </span>
              </td>
              <td className="fit">
                <StatusChip status={b.status} tone={STATUS_TONE[b.status]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
