import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, CalendarClock, Laptop, Store, UserRound, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api } from "../../../lib/api";
import { hardwareQuery, peopleQuery } from "../../../queries/assets";
import { repairContactsQuery, KIND_LABEL } from "../../../queries/repair";
import { ROUTE_KIND } from "../../../queries/work-orders";
import { PRIORITIES } from "../../../queries/complaints";
import "../../../features/requests/requests.css";
import "../../../features/complaints/complaints.css";
import "../../../features/work-orders/work-orders.css";

export const Route = createFileRoute("/_authed/work-orders/new")({
  beforeLoad: (opts) => {
    const ctx = guard("work-orders")(opts);
    // Reading jobs is one thing; raising one on its own is another.
    if (!can(opts.context.user, "workorders.manage")) throw notFound();
    return ctx;
  },
  component: NewWorkOrderPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * A job with no complaint behind it: six-month servicing, or something found
 * broken in stock that nobody reported. A job off a complaint is raised from
 * the complaint itself, where the item and the problem are already known.
 */
function NewWorkOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [kind, setKind] = useState("maintenance");
  const [onAsset, setOnAsset] = useState(true);
  const [assetId, setAssetId] = useState("");
  const [other, setOther] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [outside, setOutside] = useState(false);
  const [kindRoute, setKindRoute] = useState("official");
  const [assigneeId, setAssigneeId] = useState("");
  const [contactId, setContactId] = useState("");
  const [dueOn, setDueOn] = useState("");

  const assets = useQuery({ ...hardwareQuery(), enabled: onAsset });
  const contacts = useQuery({ ...repairContactsQuery, enabled: outside });
  const people = useQuery({ ...peopleQuery(), enabled: !outside });

  const picked = useMemo(() => (assets.data ?? []).find((a) => String(a.id) === assetId), [assets.data, assetId]);
  // In warranty the brand covers it, so that route is offered on this item only.
  const inWarranty = Boolean(picked?.warrantyTill && new Date(picked.warrantyTill) > new Date());
  const route = outside ? kindRoute : "internal";
  const wanted = ROUTE_KIND[route];
  const list = (contacts.data ?? [])
    .filter((t) => t.kind === wanted && t.status === "Active")
    .sort((a, b) => Number(b.brand === picked?.product?.brand) - Number(a.brand === picked?.product?.brand) || a.name.localeCompare(b.name));
  const contactPicked = list.find((t) => String(t.id) === contactId);

  const item = onAsset ? Boolean(assetId) : other.trim().length >= 2;
  const who = outside ? Boolean(contactId) : Boolean(assigneeId);
  const ready = item && who && title.trim().length >= 3;

  const send = useMutation({
    mutationFn: () =>
      api("/work-orders", {
        method: "POST",
        body: {
          kind,
          ...(onAsset ? { assetId: Number(assetId) } : { other }),
          title,
          ...(details.trim() && { details }),
          priority,
          route,
          ...(outside ? { repairContactId: Number(contactId) } : { assigneeId }),
          ...(dueOn && { dueOn }),
        },
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      navigate({ to: "/work-orders/$workOrderId", params: { workOrderId: String(created.id) } });
    },
  });

  return (
    <>
      <div className="page-head">
        <Link to="/work-orders" className="back-link">
          <ArrowLeft {...ICON} />
          Work orders
        </Link>
        <h1>New work order</h1>
        <p>
          A job nobody complained about: servicing that's due, or something found broken in stock. To fix a reported problem, open its complaint and raise the
          job from there.
        </p>
      </div>

      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <section className="panel">
          <div className="panel__head">
            <h2>The job</h2>
          </div>
          <div className="panel__body form">
            <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="What kind of job">
              {[
                { id: "maintenance", label: "Servicing that's due", Icon: CalendarClock },
                { id: "repair", label: "Something is broken", Icon: Wrench },
              ].map(({ id, label, Icon }) => (
                <button key={id} type="button" role="radio" aria-checked={kind === id} aria-selected={kind === id} onClick={() => setKind(id)}>
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>

            <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="What it is about">
              {[
                { id: "asset", label: "One of our assets", Icon: Laptop },
                { id: "other", label: "Something else", Icon: Wrench },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={onAsset === (id === "asset")}
                  aria-selected={onAsset === (id === "asset")}
                  onClick={() => setOnAsset(id === "asset")}
                >
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>

            {onAsset ? (
              <label className="form-field">
                <span>Which one</span>
                <select className="select select--field" value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                  <option value="">Pick an asset…</option>
                  {(assets.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetNo} · {a.product.brand} {a.product.productName}
                      {a.assignedTo ? ` · ${a.assignedTo.name}` : " · in stock"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="form-field">
                <span>What it is</span>
                <input type="text" maxLength={80} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Server room AC" />
              </label>
            )}

            <label className="form-field">
              <span>Title</span>
              <input
                type="text"

                minLength={3}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Six-month AC service"
              />
            </label>

            <label className="form-field">
              <span>What to do (optional)</span>
              <textarea rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Gas top-up and filter clean." />
            </label>

            <div className="wo-act__admin">
              <label className="form-field">
                <span>Priority</span>
                <select className="select select--field" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>
                  <CalendarClock {...ICON} />
                  Due by (optional)
                </span>
                <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
              </label>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Who does it</h2>
            <p>Somebody in-house sees the job when they sign in. An outside contact can't, so you'd keep its status up to date for them.</p>
          </div>
          <div className="panel__body form rep">
            <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Who does the job">
              {[
                { id: "in", label: "Someone in-house", Icon: UserRound },
                { id: "out", label: "Outside contact", Icon: Wrench },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={outside === (id === "out")}
                  aria-selected={outside === (id === "out")}
                  onClick={() => setOutside(id === "out")}
                >
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>

            {!outside && (
              <label className="form-field">
                <span>Who does it</span>
                <select className="select select--field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                  <option value="">Pick a person…</option>
                  {(people.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {outside && (
              <>
                <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Where it goes">
                  {[
                    inWarranty && { id: "warranty", label: "Brand service", Icon: Building2 },
                    { id: "official", label: "Authorised centre", Icon: Building2 },
                    { id: "unofficial", label: "Local shop", Icon: Store },
                  ]
                    .filter(Boolean)
                    .map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={kindRoute === id}
                        aria-selected={kindRoute === id}
                        onClick={() => {
                          setKindRoute(id);
                          setContactId("");
                        }}
                      >
                        <Icon {...ICON} />
                        {label}
                      </button>
                    ))}
                </div>
                {inWarranty && kindRoute !== "warranty" && (
                  <p className="form-hint">
                    This one is still under warranty — <strong>{picked?.product?.brand ?? "the maker"}</strong> would cover it.
                  </p>
                )}
                <label className="form-field">
                  <span>{KIND_LABEL[wanted]}</span>
                  <select className="select select--field" value={contactId} onChange={(e) => setContactId(e.target.value)} disabled={list.length === 0}>
                    <option value="">{list.length ? "Pick a contact…" : "Nobody on the list yet"}</option>
                    {list.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.brand ? ` · ${t.brand}` : ""}
                        {t.company ? ` · ${t.company}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {contactPicked && <p className="rep__phone">{contactPicked.phone}</p>}
                {contacts.data && list.length === 0 && (
                  <p className="form-hint">
                    No {KIND_LABEL[wanted].toLowerCase()} on the list. Add one in <strong>Repair contacts</strong>.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {send.isError && <p className="form-error">{send.error.message}</p>}
        <div className="form-actions">
          <Link to="/work-orders" className="btn">
            Cancel
          </Link>
          <button type="submit" className="btn btn--primary" disabled={!ready || send.isPending}>
            {send.isPending ? "Raising…" : "Raise work order"}
          </button>
        </div>
      </form>
    </>
  );
}
