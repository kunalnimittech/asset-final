import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { guard } from "../../lib/guard";
import { canSeePrices } from "../../lib/access";
import { reviewQuery } from "../../queries/requests";
import { RequestTable, RequestTableSkeleton } from "../../features/requests/RequestTable";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import "../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/review")({
  beforeLoad: guard("review"),
  loader: ({ context }) => context.queryClient.prefetchQuery(reviewQuery()),
  component: ReviewPage,
});

const TABS = [
  { id: "you", label: "Waiting for you", test: (r) => r.status === "In review" },
  { id: "stock", label: "Waiting on stock", test: (r) => r.status === "Awaiting stock" },
  { id: "done", label: "Done", test: (r) => r.status === "Fulfilled" || r.status === "Rejected" },
];

/** A manager's list: requests an admin sent them. Open one to assign from stock or ask the asset manager. */
function ReviewPage() {
  const { user } = Route.useRouteContext();
  const review = useQuery(reviewQuery());
  const [tab, setTab] = useState("you");
  const all = review.data ?? [];
  const shown = all.filter(TABS.find((t) => t.id === tab).test);
  const page = usePage(shown, { reset: tab });
  const prices = canSeePrices(user.role);

  return (
    <>
      <div className="page-head">
        <h1>To review</h1>
        <p>Requests an admin sent you. Open one to assign what's in stock, or ask the asset manager for the rest.</p>
      </div>

      <section className="panel">
        <div className="picker-bar">
          <div className="chips" role="tablist" aria-label="Requests">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="chip" onClick={() => setTab(t.id)}>
                {t.label}
                <span className="chip__count">{all.filter(t.test).length}</span>
              </button>
            ))}
          </div>
        </div>
        {review.isPending && <RequestTableSkeleton manager={false} prices={prices} what="your queue" />}
        {review.isError && (
          <div className="panel__body">
            <p className="form-error">{review.error.message}</p>
          </div>
        )}
        {review.data && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Inbox size={20} strokeWidth={1.75} />
            </span>
            <strong>{tab === "you" ? "You're all caught up" : "Nothing here"}</strong>
            <span>{tab === "you" ? "When an admin sends you a request, it shows up here." : "Requests move here as they progress."}</span>
          </div>
        )}
        {shown.length > 0 && (
          <>
            <RequestTable rows={page.rows} manager={false} prices={prices} />
            <Pager page={page} noun="requests" />
          </>
        )}
      </section>
    </>
  );
}
