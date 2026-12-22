import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, FolderPlus, PackagePlus, Search } from "lucide-react";
import { api } from "../../lib/api";
import { categoriesQuery, productsQuery } from "../../queries/requests";
import { formatINR } from "../../lib/format";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import "./catalog.css";

const ICON = { size: 16, strokeWidth: 1.75 };

/* Short, because the catalogue sits between two other lists on the inventory
   page. Matches PER_PAGE there. */
const PER_PAGE = 6;

const BLANK = {
  brand: "",
  productName: "",
  model: "",
  specifications: "",
  subcategoryId: "",
  unitPrice: "",
  hsnCode: "",
  gstRate: "",
  reorderLevel: 0,
  reorderQty: 0,
  pmMonths: 0,
  pmIntervalMonths: 0,
};

/**
 * The catalogue: what the company buys, and the service plan each one carries.
 * pmMonths and pmIntervalMonths are the whole GRN-to-maintenance link — a
 * product with them set puts every asset received against it on a schedule.
 */
export function Catalogue({ manages }) {
  const qc = useQueryClient();
  const products = useQuery(productsQuery());
  const tree = useQuery(categoriesQuery());
  const [open, setOpen] = useState(null); // null | "product" | "type"
  const [error, setError] = useState("");
  const [form, setForm] = useState(BLANK);
  const [type, setType] = useState({ categoryId: "", catName: "", kind: "HARDWARE", typeName: "" });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });

  const subs = useMemo(
    () => (tree.data ?? []).flatMap((c) => c.subcategories.map((s) => ({ ...s, category: c.name, kind: c.kind }))),
    [tree.data],
  );

  const cats = tree.data ?? [];
  // With nothing in the catalogue there is no category to pick, so the form
  // goes straight to making one instead of offering an empty dropdown.
  const makingCategory = cats.length === 0 || type.categoryId === "new";
  const typeReady = makingCategory ? Boolean(type.catName.trim() && type.typeName.trim()) : Boolean(type.categoryId && type.typeName.trim());
  const typeMissing = makingCategory
    ? !type.catName.trim()
      ? "Name the category first."
      : "Name the first type in it."
    : !type.categoryId
      ? "Pick a category first."
      : "Name the type.";

  const productReady = Boolean(form.subcategoryId && form.brand.trim() && form.productName.trim());
  const productMissing = !form.subcategoryId ? "Pick a type first." : !form.brand.trim() ? "A brand is needed." : "A product name is needed.";

  const addProduct = useMutation({
    mutationFn: () =>
      api("/products", {
        method: "POST",
        body: {
          ...form,
          subcategoryId: Number(form.subcategoryId),
          unitPrice: Number(form.unitPrice || 0),
          reorderLevel: Number(form.reorderLevel || 0),
          reorderQty: Number(form.reorderQty || 0),
          pmMonths: Number(form.pmMonths || 0),
          pmIntervalMonths: Number(form.pmIntervalMonths || 0),
        },
      }),
    onSuccess: () => {
      setForm(BLANK);
      setOpen(null);
      setError("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });

  const addType = useMutation({
    // A new category is useless without a type to hold products, so both are
    // made in one go and the person lands ready to add a product.
    mutationFn: async () => {
      const categoryId = makingCategory
        ? (await api("/products/categories", { method: "POST", body: { name: type.catName, kind: type.kind } })).id
        : Number(type.categoryId);
      return api("/products/subcategories", { method: "POST", body: { categoryId, name: type.typeName } });
    },
    onSuccess: () => {
      setType({ categoryId: "", catName: "", kind: "HARDWARE", typeName: "" });
      setOpen(null);
      setError("");
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => setError(err.message),
  });

  const all = useMemo(() => products.data ?? [], [products.data]);
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((p) =>
      `${p.brand} ${p.productName} ${p.model ?? ""} ${p.specifications ?? ""} ${p.subcategory?.name ?? ""} ${p.subcategory?.category?.name ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [all, search]);
  const page = usePage(rows, { reset: search, size: PER_PAGE });

  return (
    <section className="panel">
      <div className="panel__head panel__head--row">
        <div>
          <h2>Catalogue</h2>
          <p>What the company buys. The service plan here is what puts a received asset on a maintenance schedule on its own.</p>
        </div>
        {manages && open === null && (
          <div className="cat-acts">
            <button type="button" className="btn btn--compact" onClick={() => setOpen("type")}>
              <FolderPlus {...ICON} />
              New type
            </button>
            <button
              type="button"
              className="btn btn--compact btn--primary"
              disabled={subs.length === 0}
              title={subs.length === 0 ? "Add a type first — a product has to sit under one" : undefined}
              onClick={() => setOpen("product")}
            >
              <PackagePlus {...ICON} />
              New product
            </button>
          </div>
        )}
      </div>

      {manages && subs.length === 0 && open === null && (
        <div className="panel__body">
          <p className="muted">
            Nothing in the catalogue yet. Start with a type — a category like Electronics and a type under it like Laptops — then add products
            to it.
          </p>
        </div>
      )}

      {open === "type" && (
        <div className="panel__body cat-form">
          {cats.length > 0 && (
            <label className="form-field">
              <span>Category</span>
              <select
                className="select select--field"
                value={type.categoryId}
                onChange={(e) => setType((t) => ({ ...t, categoryId: e.target.value }))}
              >
                <option value="">Pick one</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="new">— start a new category —</option>
              </select>
            </label>
          )}

          {makingCategory && (
            <>
              <label className="form-field">
                <span>{cats.length === 0 ? "Category to start with" : "Name of the new category"}</span>
                <input
                  value={type.catName}
                  onChange={(e) => setType((t) => ({ ...t, catName: e.target.value }))}
                  placeholder="Electronics"
                />
              </label>
              <label className="form-field">
                <span>What is in it</span>
                <select className="select select--field" value={type.kind} onChange={(e) => setType((t) => ({ ...t, kind: e.target.value }))}>
                  <option value="HARDWARE">Hardware (serial numbers)</option>
                  <option value="SOFTWARE">Software (licence seats)</option>
                </select>
              </label>
            </>
          )}

          <label className="form-field">
            <span>{makingCategory ? "First type in it" : "Name of the type"}</span>
            <input value={type.typeName} onChange={(e) => setType((t) => ({ ...t, typeName: e.target.value }))} placeholder="Laptops" />
          </label>

          {error && <p className="form-error">{error}</p>}
          <div className="cat-form__act">
            <button type="button" className="btn btn--compact btn--primary" disabled={!typeReady || addType.isPending} onClick={() => addType.mutate()}>
              {addType.isPending ? "Saving…" : "Add it"}
            </button>
            <button type="button" className="btn btn--compact" onClick={() => { setOpen(null); setError(""); }}>
              Cancel
            </button>
            {/* A greyed-out button with no reason beside it is the thing people get stuck on. */}
            {!typeReady && <span className="cat-form__why">{typeMissing}</span>}
          </div>
        </div>
      )}

      {open === "product" && (
        <div className="panel__body cat-form">
          <label className="form-field">
            <span>Type</span>
            <select className="select select--field" value={form.subcategoryId} onChange={set("subcategoryId")}>
              <option value="">Pick one</option>
              {subs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.category} · {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Brand</span>
            <input value={form.brand} onChange={set("brand")} placeholder="Dell" />
          </label>
          <label className="form-field">
            <span>Product</span>
            <input value={form.productName} onChange={set("productName")} placeholder="Latitude 5440" />
          </label>
          <label className="form-field">
            <span>Model</span>
            <input value={form.model} onChange={set("model")} placeholder="i5-1335U" />
          </label>
          <label className="form-field cat-form__wide">
            <span>Specs</span>
            <input value={form.specifications} onChange={set("specifications")} placeholder='14" FHD, 16 GB RAM, 512 GB SSD' />
          </label>
          <label className="form-field">
            <span>Price (₹)</span>
            <input type="number" min="0" step="0.01" value={form.unitPrice} onChange={set("unitPrice")} />
          </label>
          <label className="form-field">
            <span>GST %</span>
            <input type="number" min="0" max="100" step="0.01" value={form.gstRate} onChange={set("gstRate")} placeholder="18" />
          </label>
          <label className="form-field">
            <span>HSN code</span>
            <input value={form.hsnCode} onChange={set("hsnCode")} placeholder="8471" />
          </label>
          <label className="form-field">
            <span>Keep in stock</span>
            <input type="number" min="0" value={form.reorderLevel} onChange={set("reorderLevel")} />
          </label>
          <label className="form-field">
            <span>Buy this many</span>
            <input type="number" min="0" value={form.reorderQty} onChange={set("reorderQty")} />
          </label>

          <p className="cat-form__note cat-form__wide">
            <CalendarClock {...ICON} />
            Service plan: leave both at 0 and nothing is scheduled. Set 24 and 3 and every one received gets a two-year plan serviced every three months.
          </p>
          <label className="form-field">
            <span>Plan runs (months)</span>
            <input type="number" min="0" max="120" value={form.pmMonths} onChange={set("pmMonths")} />
          </label>
          <label className="form-field">
            <span>Service every (months)</span>
            <input type="number" min="0" max="60" value={form.pmIntervalMonths} onChange={set("pmIntervalMonths")} />
          </label>

          {error && <p className="form-error cat-form__wide">{error}</p>}
          <div className="cat-form__act">
            <button type="button" className="btn btn--compact btn--primary" disabled={!productReady || addProduct.isPending} onClick={() => addProduct.mutate()}>
              {addProduct.isPending ? "Saving…" : "Add to the catalogue"}
            </button>
            <button type="button" className="btn btn--compact" onClick={() => { setOpen(null); setError(""); }}>
              Cancel
            </button>
            {!productReady && <span className="cat-form__why">{productMissing}</span>}
          </div>
        </div>
      )}

      {all.length > 0 && (
        <div className="picker-bar">
          <div className="picker-bar__tools">
            <label className="search">
              <Search {...ICON} />
              <input
                type="search"
                placeholder="Product, model, type"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search the catalogue"
              />
            </label>
          </div>
        </div>
      )}

      {all.length > 0 && rows.length === 0 && (
        <div className="panel__body">
          <p className="muted">Nothing in the catalogue matches “{search}”.</p>
        </div>
      )}

      {rows.length > 0 && (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets">
            <thead>
              <tr>
                <th>Product</th>
                <th>Type</th>
                <th className="num fit">Price</th>
                <th className="fit">Service plan</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="cell-2">
                      <strong>
                        {p.brand} {p.productName}
                      </strong>
                      <span>{p.model ? `Model ${p.model}` : p.specifications || "—"}</span>
                    </span>
                  </td>
                  <td>
                    {p.category.name} · {p.subcategory.name}
                  </td>
                  <td className="num fit">{p.unitPrice === undefined ? "—" : formatINR(p.unitPrice)}</td>
                  <td className="fit">
                    {p.pmMonths > 0 && p.pmIntervalMonths > 0 ? (
                      <span className="pm-state" data-state="Due">
                        {p.pmMonths} mo, every {p.pmIntervalMonths}
                      </span>
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} noun="products" />
    </section>
  );
}
