import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, Boxes, Check, Laptop, PackageSearch, Pencil, Search, TriangleAlert } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { stockQueueQuery } from "../../queries/requests";
import { stockLevelsQuery } from "../../queries/assets";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { SkeletonList, SkeletonTable } from "../../components/Skeleton";
import { Catalogue } from "../../features/catalog/Catalogue";
import "../../features/maintenance/maintenance.css";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";
import "../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/inventory")({
  beforeLoad: guard("inventory"),
  loader: ({ context }) => {
    context.queryClient.prefetchQuery(stockQueueQuery());
    context.queryClient.prefetchQuery(stockLevelsQuery());
  },
  component: InventoryPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/* Three lists stacked on one page: at the usual twenty a row each they run far
   past the fold and you scroll to reach the next one. Six keeps all three in
   view, and the search above each is how you get to a particular product. */
const PER_PAGE = 6;


function InventoryPage() {
  const { access, user } = Route.useRouteContext();
  const queue = useQuery(stockQueueQuery());
  const levels = useQuery(stockLevelsQuery());
  const setsLevels = can(user, "inventory.reorder");
  const keepsCatalog = can(user, "catalog.manage");
  const lows = (levels.data ?? []).filter((l) => l.low);
  const queuePage = usePage(queue.data ?? [], { size: PER_PAGE });

  const allLevels = useMemo(() => levels.data ?? [], [levels.data]);
  const [levelSearch, setLevelSearch] = useState("");
  const shownLevels = useMemo(() => {
    const q = levelSearch.trim().toLowerCase();
    if (!q) return allLevels;
    return allLevels.filter((l) =>
      `${l.product.brand} ${l.product.productName} ${l.product.subcategory?.name ?? ""}`.toLowerCase().includes(q),
    );
  }, [allLevels, levelSearch]);
  const levelsPage = usePage(shownLevels, { reset: levelSearch, size: PER_PAGE });

  return (
    <>
      <div className="page-head">
        <h1>Inventory</h1>
        <p>
          {access === "full"
            ? "What managers are waiting on, and how much of everything is in stock. Open a request to add the stock and assign it."
            : "What managers are waiting on, and how much of everything is in stock."}
        </p>
      </div>

      {lows.length > 0 && (
        <div className="banner" role="status">
          <TriangleAlert {...ICON} />
          <p>
            <strong>Low on {lows.length === 1 ? "1 product" : `${lows.length} products`}:</strong>{" "}
            {lows
              .slice(0, 4)
              .map((l) => `${l.product.brand} ${l.product.productName}`)
              .join(", ")}
            {lows.length > 4 && ` and ${lows.length - 4} more`}
          </p>
        </div>
      )}

      <section className="panel">
        <div className="panel__head">
          <h2>Waiting on stock</h2>
          <p>Items a manager couldn't hand out because there were none left.</p>
        </div>
        {queue.isPending && <SkeletonList what="the queue" lead trail="button" rows={3} />}
        {queue.isError && (
          <div className="panel__body">
            <p className="form-error">{queue.error.message}</p>
          </div>
        )}
        {queue.data?.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <PackageSearch size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing waiting</strong>
            <span>When a manager asks for something that's out of stock, it shows up here.</span>
          </div>
        )}
        {queue.data?.length > 0 && (
          <ul className="queue arrive">
            {queuePage.rows.map((q) => (
              <li key={q.id} className="queue__item">
                <span className="line__icon" aria-hidden>
                  {q.product.category.kind === "SOFTWARE" ? <AppWindow {...ICON} /> : <Laptop {...ICON} />}
                </span>
                <span className="cell-2 queue__what">
                  <strong>
                    {q.still} × {q.product.brand} {q.product.productName}
                  </strong>
                  <span>
                    for {q.request.requestedBy.name} · {q.request.requestNo} · asked by {q.forwardedBy?.name ?? "manager"} {formatDate(q.forwardedAt)}
                  </span>
                  {q.forwardNote && <span className="queue__note">“{q.forwardNote}”</span>}
                </span>
                <Link to="/requests/$requestId" params={{ requestId: String(q.request.id) }} className={access === "full" ? "btn btn--compact btn--primary" : "btn btn--compact"}>
                  {access === "full" ? "Add stock" : "Open"}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pager page={queuePage} noun="waiting" />
      </section>

      <Catalogue manages={keepsCatalog} />

      <section className="panel">
        <div className="panel__head">
          <h2>Stock levels</h2>
          <p>
            Hardware in stock and free licence seats. Amber = can&rsquo;t cover what&rsquo;s waiting, below the level we keep, or none left.
            {setsLevels ? " Set a keep level and anything under it turns up on the buy list on its own." : ""}
          </p>
        </div>
        {levels.isPending && (
          <SkeletonTable
            what="stock levels"
            className="table table--assets"
            cols={[
              { label: "Product", kind: "two" },
              { label: "Available", className: "num fit", kind: "num" },
              { label: "In use", className: "num fit", kind: "num" },
              { label: "Waiting", className: "num fit", kind: "num" },
              { label: "Keep", className: "num fit", kind: "num" },
            ]}
          />
        )}
        {levels.isError && (
          <div className="panel__body">
            <p className="form-error">{levels.error.message}</p>
          </div>
        )}
        {allLevels.length > 0 && (
          <div className="picker-bar">
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input
                  type="search"
                  placeholder="Product or type"
                  value={levelSearch}
                  onChange={(e) => setLevelSearch(e.target.value)}
                  aria-label="Search stock levels"
                />
              </label>
            </div>
          </div>
        )}
        {levels.data?.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Boxes size={20} strokeWidth={1.75} />
            </span>
            <strong>No stock yet</strong>
            <span>Products show up here once there's stock or someone is waiting for one.</span>
          </div>
        )}
        {allLevels.length > 0 && shownLevels.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Boxes size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing matches that</strong>
            <span>No product matches “{levelSearch}”. Try part of the name or its type.</span>
          </div>
        )}
        {shownLevels.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--assets arrive">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num fit">Available</th>
                  <th className="num fit">In use</th>
                  <th className="num fit">Waiting</th>
                  <th className="num fit">Keep</th>
                </tr>
              </thead>
              <tbody>
                {levelsPage.rows.map((l) => (
                  <tr key={l.product.id} data-low={l.low || undefined}>
                    <td>
                      <span className="cell-2">
                        <strong>
                          {l.product.brand} {l.product.productName}
                        </strong>
                        <span>
                          {l.product.subcategory.name} · {l.product.category.kind === "SOFTWARE" ? "free seats" : "in stock"}
                        </span>
                      </span>
                    </td>
                    <td className="num fit">
                      <span className={l.low ? "text-warn" : undefined}>{l.available}</span>
                    </td>
                    <td className="num fit muted">{l.inUse}</td>
                    <td className="num fit">{l.waiting > 0 ? <span className="text-warn">{l.waiting}</span> : <span className="muted">0</span>}</td>
                    <td className="num fit">
                      <KeepLevel row={l} editable={setsLevels} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={levelsPage} noun="products" />
      </section>
    </>
  );
}


/* The level we want to keep on the shelf. Anything under it reaches the buy list
   on its own, so this is the one number an asset manager edits from here. */
function KeepLevel({ row, editable }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState(String(row.product.reorderLevel ?? 0));
  const [qty, setQty] = useState(String(row.product.reorderQty ?? 0));

  const save = useMutation({
    mutationFn: (body) => api(`/products/${row.product.id}/reorder`, { method: "PATCH", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assets", "stock"] });
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      setOpen(false);
    },
  });

  if (!editable) {
    return row.product.reorderLevel > 0 ? <span className="mono-num">{row.product.reorderLevel}</span> : <span className="muted">—</span>;
  }

  if (!open) {
    return (
      <button type="button" className="keep-level" onClick={() => setOpen(true)} aria-label={`Set the keep level for ${row.product.productName}`}>
        {row.product.reorderLevel > 0 ? <span className="mono-num">{row.product.reorderLevel}</span> : <span className="muted">—</span>}
        <Pencil size={13} strokeWidth={1.75} />
      </button>
    );
  }

  return (
    <span className="keep-edit">
      <label>
        <span>Keep</span>
        <input type="number" min="0" max="9999" value={level} onChange={(e) => setLevel(e.target.value)} autoFocus aria-label="Keep at least" />
      </label>
      <label>
        <span>Buy</span>
        <input type="number" min="0" max="9999" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Buy this many at a time" />
      </label>
      <button
        type="button"
        className="btn btn--sm"
        onClick={() => save.mutate({ reorderLevel: Number(level) || 0, reorderQty: Number(qty) || 0 })}
        disabled={save.isPending}
        aria-label="Save the keep level"
      >
        <Check size={14} strokeWidth={2} />
      </button>
      {save.isError && <em>{save.error.message}</em>}
    </span>
  );
}
