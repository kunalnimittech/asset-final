import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, Send } from "lucide-react";
import { guard } from "../../lib/guard";
import { api } from "../../lib/api";
import { requestsQuery } from "../../queries/requests";
import { peopleQuery } from "../../queries/assets";
import { RequestTable, RequestTableSkeleton } from "../../features/requests/RequestTable";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { isManager } from "../../lib/access";
import "../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/approvals")({
  beforeLoad: guard("approvals"),
  loader: ({ context }) => {
    context.queryClient.prefetchQuery(requestsQuery());
    context.queryClient.prefetchQuery(peopleQuery());
  },
  component: ApprovalsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
// A manager's own request has no one above it, so it comes to the admin to review.
const yours = (r) => r.adminHandles && (r.status === "Submitted" || (r.status === "In review" && !r.reportingTo));
const TABS = [
  { id: "new", label: "Needs a manager", test: (r) => r.status === "Submitted" && !r.adminHandles },
  { id: "yours", label: "From managers", test: yours },
  { id: "open", label: "In progress", test: (r) => (r.status === "In review" || r.status === "Awaiting stock") && !yours(r) },
];
const EMPTY = {
  new: ["Nothing waiting for you", "New requests show up here as soon as someone raises one."],
  yours: ["No requests from managers", "When a manager asks for something, it comes straight here. Open it and assign it yourself."],
  open: ["Nothing in progress", "Requests with a manager or waiting on stock show up here until they're done."],
};

/** Admin: every new request waits here until someone picks the manager who reviews it. */
function ApprovalsPage() {
  const requests = useQuery(requestsQuery());
  const [tab, setTab] = useState("new");
  const all = requests.data ?? [];
  const shown = all.filter(TABS.find((t) => t.id === tab).test);
  const page = usePage(shown, { reset: tab });

  return (
    <>
      <div className="page-head">
        <h1>Approvals</h1>
        <p>New requests wait here until you pick the manager who reviews them. Managers' own requests come to you to review.</p>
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
        {requests.isPending && <RequestTableSkeleton manager={tab === "open"} prices action={tab === "new"} />}
        {requests.isError && (
          <div className="panel__body">
            <p className="form-error">{requests.error.message}</p>
          </div>
        )}
        {requests.data && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <ClipboardCheck size={20} strokeWidth={1.75} />
            </span>
            <strong>{EMPTY[tab][0]}</strong>
            <span>{EMPTY[tab][1]}</span>
          </div>
        )}
        {shown.length > 0 && (
          <>
            <RequestTable rows={page.rows} manager={tab === "open"} prices action={tab === "new" ? (r) => <SendTo key={r.id} request={r} /> : undefined} />
            <Pager page={page} noun="requests" />
          </>
        )}
      </section>
    </>
  );
}

/** Pick a manager (their own manager is suggested) and send it. */
function SendTo({ request: r }) {
  const people = useQuery(peopleQuery());
  const queryClient = useQueryClient();
  const [managerId, setManagerId] = useState(r.requestedBy.reportingTo?.id ?? "");
  // Somebody who could review this one. Until there is one, the request stays
  // with the admin — who can open it and hand the stock over themselves.
  const managers = (people.data ?? []).filter((p) => isManager(p) && p.id !== r.requestedBy.id);
  const send = useMutation({
    mutationFn: () => api(`/requests/${r.id}/route`, { method: "POST", body: { managerId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["requests"] }),
  });
  return (
    <form
      className="send-to"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <select
        className="select"
        value={managerId}
        onChange={(e) => setManagerId(e.target.value)}
        disabled={managers.length === 0}
        aria-label={`Manager for ${r.requestNo}`}
      >
        <option value="">{managers.length ? "Manager…" : "No managers yet"}</option>
        {managers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button type="submit" className="btn btn--compact btn--primary" disabled={!managerId || send.isPending} title="Send to manager">
        <Send {...ICON} />
        Send
      </button>
      {people.data && managers.length === 0 && (
        <span className="send-to__error muted">
          Nobody has the Manager role yet. Open {r.requestNo} and hand it over yourself, or give someone the role in Setup.
        </span>
      )}
      {send.isError && <span className="form-error send-to__error">{send.error.message}</span>}
    </form>
  );
}
