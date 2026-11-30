import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { guard } from "../../../lib/guard";
import { requestQuery } from "../../../queries/requests";
import { formatDate, formatDateTime, formatINR } from "../../../lib/format";
import { StatusChip } from "../../../features/requests/StatusChip";
import "../../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/requests/$requestId")({
  beforeLoad: guard("requests"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(requestQuery(params.requestId)),
  component: RequestPage,
});

// The steps every request goes through (employee flow doc). The current one
// is the request's stage; Completed comes with the purchase order (later).
const STAGES = ["Waiting for Approval", "Waiting for Purchase Order", "Completed"];

function RequestPage() {
  const { requestId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const request = useQuery(requestQuery(requestId));

  const back = (
    <Link to="/requests" className="back-link">
      <ArrowLeft size={16} strokeWidth={1.75} />
      Requests
    </Link>
  );

  if (request.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading request…</p>
      </div>
    );
  }
  if (request.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Request not found</h1>
        <p>{request.error.message}</p>
      </div>
    );
  }

  const r = request.data;
  const stageIndex = STAGES.indexOf(r.stage);
  const mine = r.requestedBy.id === user.id;

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>{r.requestNo}</h1>
          <StatusChip status={r.status} />
        </div>
        <p>
          Raised {formatDate(r.requestedDate)}
          {!mine && ` by ${r.requestedBy.name}`}
        </p>
      </div>

      <ol className="stages" aria-label="Progress">
        {STAGES.map((s, i) => (
          <li key={s} data-state={i < stageIndex ? "done" : i === stageIndex ? "now" : "next"}>
            <span className="stages__dot" />
            {s}
          </li>
        ))}
      </ol>

      <div className="split">
        <section className="panel">
          <div className="panel__head">
            <h2>Items</h2>
          </div>
          <div className="panel__body">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit price</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {r.items.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <span className="cell-2">
                          <strong>
                            {i.product.brand} {i.product.productName}
                          </strong>
                          <span>{i.product.subcategory.name}</span>
                        </span>
                      </td>
                      <td className="num">{i.quantity}</td>
                      <td className="num muted">{formatINR(i.price)}</td>
                      <td className="num">{formatINR(Number(i.price) * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Estimated total</td>
                    <td className="num">{formatINR(r.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </section>

        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>Details</h2>
            </div>
            <dl className="facts panel__body">
              {!mine && (
                <>
                  <dt>Requested by</dt>
                  <dd>
                    {r.requestedBy.name}
                    <span className="facts__sub">{r.requestedBy.email}</span>
                  </dd>
                </>
              )}
              <dt>Approver</dt>
              <dd>{r.reportingTo ? r.reportingTo.name : <span className="text-warn">Not set</span>}</dd>
              <dt>Stage</dt>
              <dd>{r.stage}</dd>
              <dt>Needed by</dt>
              <dd>{formatDate(r.expectedDate)}</dd>
              <dt>Remarks</dt>
              <dd>{r.remarks || "—"}</dd>
            </dl>
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>Timeline</h2>
            </div>
            <ol className="timeline panel__body">
              {r.timeline.map((t) => (
                <li key={t.id}>
                  <strong>{t.event}</strong>
                  <span>
                    {formatDateTime(t.eventTime)}
                    {t.eventBy && ` · ${t.eventBy.name}`}
                  </span>
                </li>
              ))}
              {r.status === "Requested" && (
                <li data-pending>
                  <strong>Waiting for {r.reportingTo ? r.reportingTo.name : "a manager"}</strong>
                  <span>Approval comes in the next release of the app.</span>
                </li>
              )}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}
