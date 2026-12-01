import { useMemo, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, Laptop, Minus, PackageOpen, Plus, Search, X } from "lucide-react";
import { guard } from "../../../lib/guard";
import { canRaiseRequest, canSeePrices } from "../../../lib/access";
import { api } from "../../../lib/api";
import { productsQuery } from "../../../queries/requests";
import { Pager } from "../../../components/Pager";
import { usePage } from "../../../lib/use-page";
import { BlueprintList } from "../../../components/Blueprint";
import { formatINR } from "../../../lib/format";
import "../../../features/requests/requests.css";

const MAX_QTY = 50;
const ICON = { size: 16, strokeWidth: 1.75 };

export const Route = createFileRoute("/_authed/requests/new")({
  beforeLoad: (ctx) => {
    const result = guard("requests")(ctx);
    if (!canRaiseRequest(ctx.context.user.role)) throw redirect({ to: "/requests", replace: true });
    return result;
  },
  loader: ({ context }) => context.queryClient.prefetchQuery(productsQuery()),
  component: NewRequestPage,
});

// Today as yyyy-mm-dd in local time, the earliest expected date allowed.
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function NewRequestPage() {
  const { user } = Route.useRouteContext();
  const prices = canSeePrices(user.role);
  const products = useQuery(productsQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Hardware or software first, then the type within it (Laptops, Design...).
  const [kind, setKind] = useState("HARDWARE");
  const [type, setType] = useState("All");
  const [search, setSearch] = useState("");
  // productId -> quantity, in the order they were added.
  const [cart, setCart] = useState(() => new Map());
  const [expectedDate, setExpectedDate] = useState("");
  const [remarks, setRemarks] = useState("");

  const all = useMemo(() => products.data ?? [], [products.data]);
  const ofKind = useMemo(() => all.filter((p) => p.category.kind === kind), [all, kind]);
  const types = useMemo(() => ["All", ...new Set(ofKind.map((p) => p.subcategory.name))], [ofKind]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ofKind.filter(
      (p) =>
        (type === "All" || p.subcategory.name === type) &&
        (!q || `${p.brand} ${p.productName} ${p.model ?? ""} ${p.specifications ?? ""}`.toLowerCase().includes(q)),
    );
  }, [ofKind, type, search]);

  const page = usePage(shown, { size: 12, reset: `${kind}|${type}|${search}` });

  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const lines = [...cart].map(([id, quantity]) => ({ product: byId.get(id), quantity })).filter((l) => l.product);
  const total = prices ? lines.reduce((sum, l) => sum + Number(l.product.unitPrice) * l.quantity, 0) : 0;
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  const setQty = (id, qty) =>
    setCart((prev) => {
      const next = new Map(prev);
      if (qty <= 0) next.delete(id);
      else next.set(id, Math.min(qty, MAX_QTY));
      return next;
    });

  const submit = useMutation({
    mutationFn: () =>
      api("/requests", {
        method: "POST",
        body: {
          items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
          expectedDate: expectedDate || null,
          remarks: remarks.trim() || null,
        },
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
      navigate({ to: "/requests/$requestId", params: { requestId: String(created.id) } });
    },
  });

  return (
    <>
      <div className="page-head">
        <Link to="/requests" className="back-link">
          <ArrowLeft {...ICON} />
          Requests
        </Link>
        <h1>New request</h1>
        <p>Pick the hardware or software you need and how many. Your manager approves it next.</p>
      </div>

      <div className="split split--cart">
        <section className="panel">
          <div className="kind-bar">
            <div className="kind-switch" role="tablist" aria-label="Hardware or software">
              {[
                { id: "HARDWARE", label: "Hardware", Icon: Laptop },
                { id: "SOFTWARE", label: "Software", Icon: AppWindow },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={kind === id}
                  onClick={() => {
                    setKind(id);
                    setType("All");
                  }}
                >
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>
            {kind === "SOFTWARE" && <span className="kind-bar__hint">Quantity = number of seats (people or devices)</span>}
          </div>
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Product type">
              {types.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={type === t} className="chip" onClick={() => setType(t)}>
                  {t}
                </button>
              ))}
            </div>
            <label className="search">
              <Search {...ICON} />
              <input type="search" placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
            </label>
          </div>

          {products.isPending && <BlueprintList what="products" trail="button" />}
          {products.isError && (
            <div className="panel__body">
              <p className="form-error">{products.error.message}</p>
            </div>
          )}
          {products.data && shown.length === 0 && (
            <div className="empty">
              <span className="empty__icon">
                <PackageOpen size={20} strokeWidth={1.75} />
              </span>
              <strong>Nothing matches</strong>
              <span>Try another word or product type.</span>
            </div>
          )}

          <ul className="product-list arrive">
            {page.rows.map((p) => {
              const qty = cart.get(p.id) ?? 0;
              return (
                <li key={p.id} className="product-row" data-picked={qty > 0 || undefined} data-no-price={!prices || undefined}>
                  <div className="product-row__text">
                    <strong>
                      {p.brand} {p.productName}
                    </strong>
                    <span>{p.specifications}</span>
                  </div>
                  {prices && <span className="product-row__price">{formatINR(p.unitPrice)}</span>}
                  {qty === 0 ? (
                    <button type="button" className="btn product-row__add" onClick={() => setQty(p.id, 1)}>
                      <Plus {...ICON} />
                      Add
                    </button>
                  ) : (
                    <Stepper value={qty} label={`${p.brand} ${p.productName}`} onChange={(n) => setQty(p.id, n)} />
                  )}
                </li>
              );
            })}
          </ul>
          <Pager page={page} noun="products" />
        </section>

        <section className="panel cart">
          <div className="panel__head">
            <h2>Your request</h2>
            <p>{units === 0 ? "Nothing added yet." : `${units} ${units === 1 ? "item" : "items"}`}</p>
          </div>

          <div className="panel__body">
            {lines.length > 0 && (
              <ul className="cart-lines" data-no-price={!prices || undefined}>
                {lines.map(({ product: p, quantity }) => (
                  <li key={p.id}>
                    <span className="cart-lines__name">
                      {quantity} × {p.brand} {p.productName}
                    </span>
                    {prices && <span className="cart-lines__amt">{formatINR(Number(p.unitPrice) * quantity)}</span>}
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove ${p.brand} ${p.productName}`} onClick={() => setQty(p.id, 0)}>
                      <X {...ICON} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {prices && (
              <div className="cart-total">
                <span>Estimated total</span>
                <strong>{formatINR(total)}</strong>
              </div>
            )}

            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                submit.mutate();
              }}
            >
              <label className="form-field">
                <span>Needed by (optional)</span>
                <input type="date" min={today()} value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </label>
              <label className="form-field">
                <span>Remarks (optional)</span>
                <textarea rows={3} maxLength={1000} placeholder="Why you need it, or anything the approver should know" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </label>
              {submit.isError && <p className="form-error">{submit.error.message}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={lines.length === 0 || submit.isPending}>
                {submit.isPending ? "Sending…" : "Send request"}
              </button>
              {prices && <p className="form-hint form-hint--after">Prices are list prices in INR; the final cost is set when it's purchased.</p>}
            </form>
          </div>
        </section>
      </div>
    </>
  );
}

function Stepper({ value, label, onChange }) {
  return (
    <div className="stepper" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" className="stepper__btn" aria-label="One less" onClick={() => onChange(value - 1)}>
        <Minus {...ICON} />
      </button>
      <span className="stepper__value" aria-live="polite">
        {value}
      </span>
      <button type="button" className="stepper__btn" aria-label="One more" disabled={value >= MAX_QTY} onClick={() => onChange(value + 1)}>
        <Plus {...ICON} />
      </button>
    </div>
  );
}
