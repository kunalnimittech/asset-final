import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, Boxes, Laptop, PackageSearch, TriangleAlert } from "lucide-react";
import { guard } from "../../lib/guard";
import { formatDate } from "../../lib/format";
import { stockQueueQuery } from "../../queries/requests";
import { stockLevelsQuery } from "../../queries/assets";
import { UserAvatar } from "../../components/UserAvatar";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { BlueprintList, BlueprintTable } from "../../components/Blueprint";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";

export const Route = createFileRoute("/_authed/inventory")({
  beforeLoad: guard("inventory"),
  loader: ({ context }) => {
    context.queryClient.prefetchQuery(stockQueueQuery());
    context.queryClient.prefetchQuery(stockLevelsQuery());
  },
  component: InventoryPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * The asset manager's desk: what managers asked for that isn't in stock
 * (oldest first), and stock levels per product with the low ones flagged.
 */
function InventoryPage() {
  const { access } = Route.useRouteContext();
  const queue = useQuery(stockQueueQuery());
  const levels = useQuery(stockLevelsQuery());
  const lows = (levels.data ?? []).filter((l) => l.low);
  const queuePage = usePage(queue.data ?? []);
  const levelsPage = usePage(levels.data ?? []);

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
        {queue.isPending && <BlueprintList what="the queue" lead trail="button" rows={3} />}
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
                <span className="queue__who">
                  <UserAvatar user={q.request.requestedBy} size={24} />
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

      <section className="panel">
        <div className="panel__head">
          <h2>Stock levels</h2>
          <p>Hardware in stock and free licence seats. Amber = can't cover what's waiting, or none left.</p>
        </div>
        {levels.isPending && (
          <BlueprintTable
            what="stock levels"
            className="table table--assets"
            cols={[
              { label: "Product", kind: "two" },
              { label: "Available", className: "num fit", kind: "num" },
              { label: "In use", className: "num fit", kind: "num" },
              { label: "Waiting", className: "num fit", kind: "num" },
            ]}
          />
        )}
        {levels.isError && (
          <div className="panel__body">
            <p className="form-error">{levels.error.message}</p>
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
        {levels.data?.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--assets arrive">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num fit">Available</th>
                  <th className="num fit">In use</th>
                  <th className="num fit">Waiting</th>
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
