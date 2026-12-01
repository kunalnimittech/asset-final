import { Link, useNavigate } from "@tanstack/react-router";
import { formatDate, formatINR } from "../../lib/format";
import { UserAvatar } from "../../components/UserAvatar";
import { StatusChip } from "./StatusChip";
import { BlueprintTable } from "../../components/Blueprint";

/**
 * Requests as a table. Each row opens the request. Columns switch on and off:
 *   who     - who asked (lists that show other people's requests)
 *   manager - who's reviewing it
 *   prices  - the estimated total (only for roles that see prices)
 *   action  - (row) => an extra cell at the end, e.g. "send to manager"
 */
export function RequestTable({ rows, who = true, manager = true, prices = false, action }) {
  const navigate = useNavigate();
  const open = (r) => navigate({ to: "/requests/$requestId", params: { requestId: String(r.id) } });

  return (
    <div className="table-wrap table-wrap--flush">
      <table className="table table--rows table--requests arrive">
        <thead>
          <tr>
            <th className="fit">Request</th>
            {who && <th>Requested by</th>}
            <th>Items</th>
            {manager && <th className="col-approver">Manager</th>}
            {prices && <th className="num fit">Total</th>}
            <th className="fit">Status</th>
            {action && <th className="fit" aria-label="Action" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={() => open(r)}>
              <td className="fit">
                <span className="cell-2">
                  {/* The link keeps each row reachable by keyboard. */}
                  <Link to="/requests/$requestId" params={{ requestId: String(r.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                    {r.requestNo}
                  </Link>
                  <span>{formatDate(r.requestedDate)}</span>
                </span>
              </td>
              {who && (
                <td>
                  <span className="table__who">
                    <UserAvatar user={r.requestedBy} size={28} />
                    <span className="cell-2">
                      <strong>{r.requestedBy.name}</strong>
                      <span>{r.requestedBy.email}</span>
                    </span>
                  </span>
                </td>
              )}
              <td className="cell-items">
                <span className="cell-2">
                  <strong className="cell-items__text">{r.summary}</strong>
                  {r.waitingOnStock > 0 && <span className="text-warn">{r.waitingOnStock} waiting on stock</span>}
                </span>
              </td>
              {manager && <td className="col-approver">{r.reportingTo ? r.reportingTo.name : <span className="muted">—</span>}</td>}
              {prices && <td className="num fit">{formatINR(r.total)}</td>}
              <td className="fit">
                <StatusChip status={r.status} />
              </td>
              {action && (
                <td className="fit" onClick={(e) => e.stopPropagation()}>
                  {action(r)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The same table as a blueprint while the list loads (same columns, same widths). */
export function RequestTableLoading({ who = true, manager = true, prices = false, action = false, what = "requests" }) {
  const cols = [
    { label: "Request", className: "fit", kind: "two" },
    who && { label: "Requested by", kind: "who" },
    { label: "Items", kind: "two" },
    manager && { label: "Manager", className: "col-approver", kind: "one" },
    prices && { label: "Total", className: "num fit", kind: "num" },
    { label: "Status", className: "fit", kind: "chip" },
    action && { label: "", className: "fit", kind: "control" },
  ].filter(Boolean);
  return <BlueprintTable what={what} className="table table--rows table--requests" cols={cols} />;
}
