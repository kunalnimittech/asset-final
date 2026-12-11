import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, CircleCheck, Film, Laptop, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { guard } from "../../../lib/guard";
import { useSeen } from "../../../lib/use-seen";
import { accessFor } from "../../../lib/access";
import { api, uploadFile } from "../../../lib/api";
import { fileSize, formatDate, formatDateTime } from "../../../lib/format";
import { complaintQuery, PRIORITIES, PRIORITY_TONE } from "../../../queries/complaints";
import { StatusChip } from "../../../features/requests/StatusChip";
import { MediaPicker } from "../../../features/complaints/MediaPicker";
import { WorkOrderPanel } from "../../../features/complaints/WorkOrderPanel";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/complaints/complaints.css";

export const Route = createFileRoute("/_authed/complaints/$complaintId")({
  // ?failed=2: that many photos didn't upload when the complaint was sent.
  validateSearch: (search) => ({ failed: Number(search.failed) > 0 ? Number(search.failed) : undefined }),
  beforeLoad: guard("complaints"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(complaintQuery(params.complaintId)),
  component: ComplaintPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const STATUSES = ["Open", "In progress", "Resolved", "Closed"];

function ComplaintPage() {
  const { complaintId } = Route.useParams();
  const { failed } = Route.useSearch();
  const { user } = Route.useRouteContext();
  // Opening it clears its notification from the bell and the menu count.
  useSeen(`/complaints/${complaintId}`);
  const query = useQuery(complaintQuery(complaintId));
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["complaints"] });

  const back = (
    <Link to="/complaints" className="back-link">
      <ArrowLeft {...ICON} />
      Complaints
    </Link>
  );
  if (query.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading complaint…</p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Complaint not found</h1>
        <p>{query.error.message}</p>
      </div>
    );
  }

  const c = query.data;
  const KindIcon = c.kind === "SOFTWARE" ? AppWindow : Laptop;
  const canScan = Boolean(accessFor(user, "scan"));

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>{c.complaintNo}</h1>
          <StatusChip status={c.status} />
          <StatusChip status={`${c.priority} priority`} tone={PRIORITY_TONE[c.priority]} />
        </div>
        <p>
          Raised {formatDate(c.createdAt)} by {c.raisedBy.id === user.id ? "you" : c.raisedBy.name}
        </p>
      </div>

      {failed && (
        <div className="banner" role="status">
          <TriangleAlert {...ICON} />
          <p>
            <strong>
              {failed} {failed === 1 ? "file" : "files"} didn't upload.
            </strong>{" "}
            The complaint was sent. Add {failed === 1 ? "it" : "them"} again under Photos and videos.
          </p>
        </div>
      )}
      {c.resolutionNote && (c.status === "Resolved" || c.status === "Closed") && (
        <div className="banner banner--ok" role="status">
          <CircleCheck {...ICON} />
          <p>
            <strong>Fixed{c.resolvedAt ? ` on ${formatDate(c.resolvedAt)}` : ""}:</strong> {c.resolutionNote}
          </p>
        </div>
      )}

      {(c.can.confirm || c.can.reopen) && <RaiserActions complaint={c} onDone={refresh} />}

      <div className="split">
        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>{c.title}</h2>
              <p className="cmp-item">
                <KindIcon {...ICON} />
                {c.kind === "SOFTWARE" ? "Software" : "Hardware"} · {c.itemLabel}
              </p>
            </div>
            <p className="panel__body cmp-description">{c.description}</p>
          </section>

          <Attachments complaint={c} onDone={refresh} />
        </div>

        <div className="stack">
          {(c.can.assign || (c.workOrders ?? []).length > 0) && <WorkOrderPanel complaint={c} onDone={refresh} />}
          {c.can.manage && <AdminPanel complaint={c} onDone={refresh} />}

          <section className="panel">
            <div className="panel__head">
              <h2>Details</h2>
            </div>
            <dl className="facts panel__body">
              <dt>Raised by</dt>
              <dd>
                {c.raisedBy.name}
                <span className="facts__sub">{c.raisedBy.email}</span>
              </dd>
              <dt>Manager</dt>
              <dd>{c.raisedBy.reportingTo ? c.raisedBy.reportingTo.name : <span className="muted">—</span>}</dd>
              <dt>Item</dt>
              <dd>
                {c.asset?.barcode && canScan ? (
                  <Link to="/asset/$code" params={{ code: c.asset.barcode }} className="asset-link">
                    {c.itemLabel}
                  </Link>
                ) : (
                  c.itemLabel
                )}
                {c.asset?.serialNumber && <span className="facts__sub">Serial {c.asset.serialNumber}</span>}
              </dd>
              <dt>Priority</dt>
              <dd>{c.priority}</dd>
            </dl>
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>Timeline</h2>
            </div>
            <ol className="timeline panel__body">
              {c.timeline.map((t) => (
                <li key={t.id}>
                  <strong>{t.event}</strong>
                  <span>
                    {formatDateTime(t.eventTime)}
                    {t.eventBy && ` · ${t.eventBy.name}`}
                  </span>
                </li>
              ))}
              {(c.status === "Open" || c.status === "In progress") && (
                <li data-pending>
                  <strong>{c.status === "Open" ? "Waiting for the admin to pick it up" : "Being worked on"}</strong>
                </li>
              )}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- photos and videos

function Attachments({ complaint: c, onDone }) {
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: async () => {
      setError("");
      const failed = [];
      for (let i = 0; i < files.length; i++) {
        const setOne = (patch) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
        setOne({ error: undefined, progress: 0 }); // a retry starts clean
        try {
          await uploadFile(`/complaints/${c.id}/attachments`, files[i].file, (p) => setOne({ progress: p }));
          setOne({ progress: 1 });
        } catch (err) {
          setOne({ error: err.message });
          failed.push(files[i]);
        }
      }
      return failed;
    },
    onSuccess: async (failed) => {
      await onDone();
      // Keep only what didn't go, so they can retry or remove it.
      setFiles((fs) =>
        fs.flatMap((f) => {
          if (failed.some((x) => x.preview === f.preview)) return [{ file: f.file, preview: f.preview, error: f.error }];
          URL.revokeObjectURL(f.preview); // sent: its preview is no longer needed
          return [];
        }),
      );
      if (failed.length) setError(`${failed.length} didn't upload. Try again or remove ${failed.length === 1 ? "it" : "them"}.`);
    },
  });
  const remove = useMutation({
    mutationFn: (attachmentId) => api(`/complaints/${c.id}/attachments/${attachmentId}`, { method: "DELETE" }),
    onSuccess: onDone,
  });

  const room = c.maxAttachments - c.attachments.length;
  if (c.attachments.length === 0 && !c.can.attach) return null;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Photos and videos</h2>
        {c.attachments.length === 0 && <p>None yet. A photo of the problem helps it get fixed faster.</p>}
      </div>
      <div className="panel__body">
        {c.attachments.length > 0 && (
          <ul className="media__grid media__grid--saved">
            {c.attachments.map((a) => (
              <li key={a.id} className="media__tile">
                {a.fileType === "video" ? (
                  <video src={a.url} controls preload="metadata" />
                ) : (
                  <a href={a.url} target="_blank" rel="noreferrer" title="Open full size">
                    {/* ImageKit resizes on the fly: ?tr=w-480 serves a small copy */}
                    <img src={`${a.url}?tr=w-480`} alt={a.name} loading="lazy" />
                  </a>
                )}
                {a.fileType === "video" && (
                  <span className="media__badge" aria-hidden>
                    <Film size={12} strokeWidth={2} />
                  </span>
                )}
                {c.can.removeAttachment && (
                  <button
                    type="button"
                    className="media__remove"
                    aria-label={`Remove ${a.name}`}
                    disabled={remove.isPending}
                    onClick={() => window.confirm("Remove this file? It's deleted from storage too.") && remove.mutate(a.id)}
                  >
                    <Trash2 size={14} strokeWidth={2} />
                  </button>
                )}
                <span className="media__meta">
                  {fileSize(a.size)} · {a.uploadedBy?.name ?? "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {remove.isError && <p className="form-error">{remove.error.message}</p>}

        {c.can.attach && (
          <div className="cmp-attach">
            <MediaPicker files={files} onChange={setFiles} disabled={send.isPending} max={room} />
            {error && <p className="form-error">{error}</p>}
            {files.length > 0 && (
              <button type="button" className="btn btn--primary btn--compact" disabled={send.isPending} onClick={() => send.mutate()}>
                {send.isPending ? "Uploading…" : `Upload ${files.length} ${files.length === 1 ? "file" : "files"}`}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- admin

function AdminPanel({ complaint: c, onDone }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(c.status);
  const [priority, setPriority] = useState(c.priority);
  const [note, setNote] = useState(c.resolutionNote ?? "");
  const dirty = status !== c.status || priority !== c.priority || note.trim() !== (c.resolutionNote ?? "");
  const needsNote = status === "Resolved" && !note.trim();

  const save = useMutation({
    mutationFn: () => api(`/complaints/${c.id}`, { method: "PATCH", body: { status, priority, resolutionNote: note } }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["complaints", String(c.id)], updated);
      await onDone();
    },
  });

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Update</h2>
        <p>Move it along. Resolved needs a note saying what was done.</p>
      </div>
      <form
        className="form panel__body"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="form-pair">
          <label className="form-field">
            <span>Status</span>
            <select className="select select--field" value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Priority</span>
            <select className="select select--field" value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="form-field">
          <span>What was done {status === "Resolved" ? "" : "(optional)"}</span>
          <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Cleaned the fan and replaced the thermal paste" />
        </label>
        {save.isError && <p className="form-error">{save.error.message}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={!dirty || needsNote || save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- the person who raised it

function RaiserActions({ complaint: c, onDone }) {
  const queryClient = useQueryClient();
  const act = useMutation({
    mutationFn: (status) => api(`/complaints/${c.id}`, { method: "PATCH", body: { status } }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["complaints", String(c.id)], updated);
      await onDone();
    },
  });
  return (
    <section className="panel route-panel">
      <div className="route-panel__text">
        <strong>{c.status === "Resolved" ? "Is it fixed?" : "Still having this problem?"}</strong>
        <span>{c.status === "Resolved" ? "Close it if it works now, or reopen it if not." : "Reopen it and the admin sees it again."}</span>
      </div>
      <div className="cmp-actions">
        {c.can.confirm && (
          <button type="button" className="btn btn--primary btn--compact" disabled={act.isPending} onClick={() => act.mutate("Closed")}>
            <CircleCheck {...ICON} />
            It's fixed, close it
          </button>
        )}
        {c.can.reopen && (
          <button type="button" className="btn btn--compact" disabled={act.isPending} onClick={() => act.mutate("Open")}>
            <RotateCcw {...ICON} />
            Not fixed, reopen
          </button>
        )}
      </div>
      {act.isError && <p className="form-error">{act.error.message}</p>}
    </section>
  );
}
