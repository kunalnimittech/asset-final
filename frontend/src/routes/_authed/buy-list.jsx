import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ListPlus, Package, Search, ShoppingCart } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { formatDate, formatINR } from "../../lib/format";
import { buyListQuery } from "../../queries/procurement";
import { SkeletonList } from "../../components/Skeleton";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";
import "../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/buy-list")({
  beforeLoad: guard("buy-list"),
  loader: ({ context }) => context.queryClient.prefetchQuery(buyListQuery()),
  component: BuyListPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const SOURCES = [
  { id: "all", label: "Everything", test: () => true },
  { id: "requests", label: "Somebody asked", test: (r) => r.fromRequests > 0 },
  { id: "reorder", label: "Running low", test: (r) => r.fromReorder > 0 },
  { id: "ordered", label: "Already ordered", test: (r) => r.onOrder > 0 },
];

function BuyListPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const list = useQuery(buyListQuery());
  const raises = can(user, "po.create");

  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState({});

  const all = useMemo(() => list.data ?? [], [list.data]);
  const counts = Object.fromEntries(SOURCES.map((s) => [s.id, all.filter(s.test).length]));

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = SOURCES.find((s) => s.id === source).test;
    return all.filter((r) => test(r) && (!q || r.product.label.toLowerCase().includes(q)));
  }, [all, source, search]);

  const chosen = Object.entries(picked).filter(([, qty]) => Number(qty) > 0);

  const toggle = (row) =>
    setPicked((p) => {
      const next = { ...p };
      if (next[row.product.id]) delete next[row.product.id];
      else next[row.product.id] = row.suggested || 1;
      return next;
    });

  const setQty = (productId, value) => setPicked((p) => ({ ...p, [productId]: value }));

  
  
  const order = () => {
    const want = chosen.map(([productId, quantity]) => {
      const row = all.find((r) => r.product.id === Number(productId));
      return {
        productId: Number(productId),
        quantity: Number(quantity),
        
        demands: (row?.demands ?? []).filter((d) => d.covered < d.needed).map((d) => ({ requestItemId: d.requestItemId, needed: d.needed - d.covered })),
      };
    });
    navigate({ to: "/procurements/new", search: { want: JSON.stringify(want) } });
  };

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Buy list</h1>
          <p>
            Everything worth buying, gathered under one product: lines a manager forwarded because the shelf was empty, and products that have fallen below the level
            you set for them.
          </p>
        </div>
        {raises && chosen.length > 0 && (
          <button type="button" className="btn" onClick={order}>
            <ShoppingCart {...ICON} />
            Order {chosen.length} {chosen.length === 1 ? "product" : "products"}
          </button>
        )}
      </div>

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter the buy list">
              {SOURCES.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={source === s.id} className="chip" onClick={() => setSource(s.id)}>
                  {s.label}
                  <span className="chip__count">{counts[s.id]}</span>
                </button>
              ))}
            </div>
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input type="search" placeholder="Product name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the buy list" />
              </label>
            </div>
          </div>
        )}

        {list.isPending && <SkeletonList what="the buy list" rows={4} lead trail="chip" />}
        {list.isError && (
          <div className="panel__body">
            <p className="form-error">{list.error.message}</p>
          </div>
        )}

        {list.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <ListPlus size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing to buy</strong>
            <span>
              Nobody is waiting on stock, and nothing has fallen below its reorder level. Set reorder levels on{" "}
              <Link to="/inventory">Inventory</Link> and this list will fill itself before anybody has to ask.
            </span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No products match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <ul className="buy-list">
            {shown.map((row) => {
              const open = row.demands.filter((d) => d.covered < d.needed);
              const covered = row.demands.filter((d) => d.covered >= d.needed);
              const isPicked = Boolean(picked[row.product.id]);
              return (
                <li key={row.product.id} className="buy-row" data-picked={isPicked || undefined}>
                  <div className="buy-row__main">
                    {raises && (
                      <label className="buy-row__pick">
                        <input type="checkbox" checked={isPicked} onChange={() => toggle(row)} aria-label={`Order ${row.product.label}`} />
                      </label>
                    )}
                    <span className="item-cell">
                      <Package {...ICON} className="item-cell__icon" />
                      <span className="cell-2">
                        <strong>{row.product.label}</strong>
                        <span>
                          {row.available} in stock
                          {row.product.kind === "SOFTWARE" ? " (seats)" : ""}
                          {row.reorderLevel ? ` · keep ${row.reorderLevel}` : ""}
                          {row.product.unitPrice ? ` · about ${formatINR(row.product.unitPrice)} each` : ""}
                        </span>
                      </span>
                    </span>

                    <span className="buy-row__why">
                      {row.fromRequests > 0 && (
                        <span className="buy-tag" data-tone="wait">
                          {row.fromRequests} asked for
                        </span>
                      )}
                      {row.fromReorder > 0 && (
                        <span className="buy-tag" data-tone="low">
                          <AlertTriangle size={12} strokeWidth={2} />
                          {row.fromReorder} to restock
                        </span>
                      )}
                      {row.onOrder > 0 && (
                        <span className="buy-tag" data-tone="muted">
                          {row.onOrder} on order
                        </span>
                      )}
                    </span>

                    {raises ? (
                      <span className="buy-row__qty">
                        {isPicked ? (
                          <input
                            type="number"
                            min="1"
                            max="500"
                            value={picked[row.product.id]}
                            onChange={(e) => setQty(row.product.id, e.target.value)}
                            aria-label={`How many ${row.product.label}`}
                          />
                        ) : (
                          <span className="buy-row__suggest">{row.suggested || "—"}</span>
                        )}
                      </span>
                    ) : (
                      <span className="buy-row__qty">
                        <span className="buy-row__suggest">{row.suggested || "—"}</span>
                      </span>
                    )}
                  </div>

                  {(open.length > 0 || covered.length > 0) && (
                    <ul className="buy-row__for">
                      {open.map((d) => (
                        <li key={d.requestItemId}>
                          <Link to="/requests/$requestId" params={{ requestId: String(d.requestId) }} className="req-no">
                            {d.requestNo}
                          </Link>
                          <span>
                            {d.who} · needs {d.needed - d.covered}
                          </span>
                          {d.note && <em>“{d.note}”</em>}
                          <span className="buy-row__since">{formatDate(d.forwardedAt)}</span>
                        </li>
                      ))}
                      {covered.map((d) => (
                        <li key={d.requestItemId} data-done="">
                          <Link to="/requests/$requestId" params={{ requestId: String(d.requestId) }} className="req-no">
                            {d.requestNo}
                          </Link>
                          <span>{d.who}</span>
                          {d.onOrderAs ? (
                            <Link to="/procurements/$poId" params={{ poId: String(d.onOrderAs.id) }} className="buy-tag" data-tone="muted">
                              on {d.onOrderAs.poNo}
                            </Link>
                          ) : (
                            <span className="buy-tag" data-tone="muted">
                              covered
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
