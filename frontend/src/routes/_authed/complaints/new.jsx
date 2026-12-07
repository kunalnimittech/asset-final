import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, Laptop } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api, uploadFile } from "../../../lib/api";
import { myItemsQuery, PRIORITIES } from "../../../queries/complaints";
import { MediaPicker } from "../../../features/complaints/MediaPicker";
import "../../../features/requests/requests.css";
import "../../../features/complaints/complaints.css";

export const Route = createFileRoute("/_authed/complaints/new")({
  beforeLoad: (ctx) => {
    const result = guard("complaints")(ctx);
    if (!can(ctx.context.user, "complaints.create")) throw redirect({ to: "/complaints", replace: true });
    return result;
  },
  loader: ({ context }) => context.queryClient.prefetchQuery(myItemsQuery()),
  component: NewComplaintPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const OTHER = "other";

function NewComplaintPage() {
  const items = useQuery(myItemsQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [kind, setKind] = useState("HARDWARE");
  const [item, setItem] = useState("");
  const [other, setOther] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [files, setFiles] = useState([]); // [{ file, preview, progress, error }]

  const choices = useMemo(() => (kind === "HARDWARE" ? items.data?.hardware : items.data?.software) ?? [], [items.data, kind]);
  // Default to their first item of this kind, or Other when they hold none.
  const picked = item || (items.data ? (choices[0] ? String(choices[0].id) : OTHER) : "");

  // Previews are object URLs: free them when the page goes away.
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useMutation({
    mutationFn: async () => {
      const body = { kind, title, description, priority };
      if (picked === OTHER) body.other = other;
      else if (kind === "HARDWARE") body.assetId = Number(picked);
      else body.licenseSeatId = Number(picked);
      const created = await api("/complaints", { method: "POST", body });

      // Then the photos and videos, one request each (Vercel caps a request at 4.5 MB).
      let failed = 0;
      for (let i = 0; i < files.length; i++) {
        const setOne = (patch) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
        try {
          await uploadFile(`/complaints/${created.id}/attachments`, files[i].file, (p) => setOne({ progress: p }));
          setOne({ progress: 1 });
        } catch (err) {
          failed++;
          setOne({ error: err.message });
        }
      }
      return { ...created, failed };
    },
    onSuccess: async ({ id, failed }) => {
      await queryClient.invalidateQueries({ queryKey: ["complaints"] });
      // A failed upload is said on the complaint's page, where they can try again.
      navigate({ to: "/complaints/$complaintId", params: { complaintId: String(id) }, search: failed ? { failed } : {} });
    },
  });

  return (
    <>
      <div className="page-head">
        <Link to="/complaints" className="back-link">
          <ArrowLeft {...ICON} />
          Complaints
        </Link>
        <h1>New complaint</h1>
        <p>Tell us what's wrong and attach a photo or a short video if it helps. Your manager and the admin can see it.</p>
      </div>

      {/* Two halves, like New request: the problem on the left; how urgent,
          the photos and Send on the right. */}
      <form
        className="split split--cart cmp-new"
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
      >
        <section className="panel">
          <div className="panel__head">
            <h2>The problem</h2>
            <p>Pick the device or software, then say what's happening.</p>
          </div>
          <div className="form panel__body">
            <Segmented
              label="Hardware or software"
              value={kind}
              onChange={(id) => {
                setKind(id);
                setItem("");
              }}
              options={[
                { id: "HARDWARE", label: "Hardware", Icon: Laptop },
                { id: "SOFTWARE", label: "Software", Icon: AppWindow },
              ]}
            />

            <label className="form-field">
              <span>{kind === "HARDWARE" ? "Which device?" : "Which software?"}</span>
              <select className="select select--field" value={picked} onChange={(e) => setItem(e.target.value)} disabled={!items.data}>
                {!items.data && <option value="">Loading your {kind === "HARDWARE" ? "devices" : "software"}…</option>}
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                {items.data && <option value={OTHER}>Other (not in this list)</option>}
              </select>
            </label>
            {picked === OTHER && (
              <label className="form-field">
                <span>Name it</span>
                <input required minLength={2} maxLength={80} value={other} onChange={(e) => setOther(e.target.value)} placeholder={kind === "HARDWARE" ? "e.g. Office wifi, 2nd floor printer" : "e.g. VPN, email"} />
              </label>
            )}
            {items.isError && <p className="form-error">{items.error.message}</p>}

            <label className="form-field">
              <span>Short title</span>
              <input required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Laptop gets very hot while charging" />
            </label>
            <label className="form-field">
              <span>What's happening?</span>
              <textarea
                required
                rows={6}
                minLength={10}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="When did it start, what you see, anything you've tried"
              />
            </label>
          </div>
        </section>

        <section className="panel cmp-side">
          <div className="panel__head">
            <h2>Details</h2>
            <p>How urgent it is, and a photo if it helps.</p>
          </div>
          <div className="form panel__body">
            <div className="form-field">
              <span>Priority</span>
              <Segmented label="Priority" value={priority} onChange={setPriority} options={PRIORITIES.map((p) => ({ id: p, label: p, dot: p }))} />
            </div>

            <div className="form-field">
              <span>Photos or video (optional)</span>
              <MediaPicker files={files} onChange={setFiles} disabled={submit.isPending} />
            </div>

            {submit.isError && <p className="form-error">{submit.error.message}</p>}
            <div className="cmp-buttons">
              <Link to="/complaints" className="btn">
                Cancel
              </Link>
              <button type="submit" className="btn btn--primary" disabled={submit.isPending || !items.data}>
                {submit.isPending ? (files.length ? "Uploading…" : "Sending…") : "Send complaint"}
              </button>
            </div>
          </div>
        </section>
      </form>
    </>
  );
}

/** Equal-width options in one track (Hardware | Software, Low | Medium | High). */
function Segmented({ label, value, onChange, options }) {
  return (
    <div className="kind-switch kind-switch--full" role="radiogroup" aria-label={label}>
      {options.map(({ id, label: text, Icon, dot }) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} aria-selected={value === id} onClick={() => onChange(id)}>
          {Icon && <Icon {...ICON} />}
          {dot && <span className="cmp-dot" data-priority={dot} aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}
