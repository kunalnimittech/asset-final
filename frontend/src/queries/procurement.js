import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";








export const vendorsQuery = (activeOnly = false) =>
  queryOptions({
    queryKey: ["vendors", "list", activeOnly ? "active" : "all"],
    queryFn: () => api(`/vendors${activeOnly ? "?active=true" : ""}`),
    staleTime: 60_000,
  });

export const vendorQuery = (id) => queryOptions({ queryKey: ["vendors", "one", String(id)], queryFn: () => api(`/vendors/${id}`), staleTime: 30_000 });

export const budgetsQuery = (activeOnly = false) =>
  queryOptions({
    queryKey: ["budgets", "list", activeOnly ? "active" : "all"],
    queryFn: () => api(`/budgets${activeOnly ? "?active=true" : ""}`),
    staleTime: 30_000,
  });

export const budgetQuery = (id) => queryOptions({ queryKey: ["budgets", "one", String(id)], queryFn: () => api(`/budgets/${id}`), staleTime: 30_000 });

export const buyListQuery = () => queryOptions({ queryKey: ["procurement", "buy-list"], queryFn: () => api("/procurements/buy-list"), staleTime: 30_000 });

export const ordersQuery = () => queryOptions({ queryKey: ["procurement", "list"], queryFn: () => api("/procurements"), staleTime: 30_000 });

export const orderQuery = (id) => queryOptions({ queryKey: ["procurement", "one", String(id)], queryFn: () => api(`/procurements/${id}`), staleTime: 20_000 });


export const myOrdersQuery = () => queryOptions({ queryKey: ["my-orders", "list"], queryFn: () => api("/my-orders"), staleTime: 20_000 });

export const myOrderQuery = (id) => queryOptions({ queryKey: ["my-orders", "one", String(id)], queryFn: () => api(`/my-orders/${id}`), staleTime: 20_000 });




export const STATUS = {
  DRAFT: "Draft",
  AWAITING: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITH_VENDOR: "With vendor",
  ACCEPTED: "Accepted",
  DISPATCHED: "Dispatched",
  PARTLY: "Partly received",
  RECEIVED: "Received",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
  SHORT_CLOSED: "Short closed",
};


export const LIVE = [
  STATUS.DRAFT,
  STATUS.AWAITING,
  STATUS.APPROVED,
  STATUS.REJECTED,
  STATUS.WITH_VENDOR,
  STATUS.ACCEPTED,
  STATUS.DISPATCHED,
  STATUS.PARTLY,
  STATUS.RECEIVED,
];

export const STATUS_TONE = {
  [STATUS.DRAFT]: "muted",
  [STATUS.AWAITING]: "wait",
  [STATUS.APPROVED]: "busy",
  [STATUS.REJECTED]: "bad",
  [STATUS.WITH_VENDOR]: "wait",
  [STATUS.ACCEPTED]: "busy",
  [STATUS.DISPATCHED]: "busy",
  [STATUS.PARTLY]: "wait",
  [STATUS.RECEIVED]: "ok",
  [STATUS.CLOSED]: "ok",
  [STATUS.CANCELLED]: "muted",
  [STATUS.SHORT_CLOSED]: "muted",
};



export const STAGES = [
  { status: STATUS.DRAFT, label: "Draft", who: "Asset manager" },
  { status: STATUS.AWAITING, label: "Approval", who: "Admin" },
  { status: STATUS.APPROVED, label: "Approved", who: "Asset manager" },
  { status: STATUS.WITH_VENDOR, label: "With vendor", who: "Vendor" },
  { status: STATUS.DISPATCHED, label: "On the way", who: "Vendor" },
  { status: STATUS.RECEIVED, label: "Received", who: "Asset manager" },
  { status: STATUS.CLOSED, label: "Closed", who: "—" },
];


export function stageIndex(status) {
  switch (status) {
    case STATUS.DRAFT:
    case STATUS.REJECTED:
      return 0;
    case STATUS.AWAITING:
      return 1;
    case STATUS.APPROVED:
      return 2;
    case STATUS.WITH_VENDOR:
    case STATUS.ACCEPTED:
      return 3;
    case STATUS.DISPATCHED:
      return 4;
    case STATUS.PARTLY:
    case STATUS.RECEIVED:
      return 5;
    case STATUS.CLOSED:
    case STATUS.SHORT_CLOSED:
      return 6;
    default:
      return 0;
  }
}


export const SUPPLIES = ["hardware", "software", "both"];
export const SUPPLIES_LABEL = { hardware: "Hardware", software: "Software", both: "Hardware and software" };

export const PAYMENT_TERMS = ["Advance", "On delivery", "7 days", "15 days", "30 days", "45 days", "60 days"];

export const TAX_MODES = ["intra", "inter", "none"];
export const TAX_MODE_LABEL = {
  intra: "CGST + SGST (same state)",
  inter: "IGST (other state)",
  none: "No GST (unregistered)",
};
export const TAX_MODE_SHORT = { intra: "CGST + SGST", inter: "IGST", none: "No GST" };

export const GST_DEFAULT = 18;




export function previewTotals(lines, taxMode) {
  const paise = (v) => Math.round(Number(v || 0) * 100);
  let subTotal = 0;
  let tax = 0;
  for (const l of lines) {
    const amount = Math.round(Number(l.quantity || 0) * paise(l.rate));
    const rate = taxMode === "none" ? 0 : Number(l.gstRate ?? GST_DEFAULT);
    subTotal += amount;
    tax += Math.round((amount * rate) / 100);
  }
  const cgst = taxMode === "intra" ? Math.floor(tax / 2) : 0;
  const sgst = taxMode === "intra" ? tax - cgst : 0;
  const igst = taxMode === "inter" ? tax : 0;
  const out = (p) => Math.round(p) / 100;
  return { subTotal: out(subTotal), cgst: out(cgst), sgst: out(sgst), igst: out(igst), grandTotal: out(subTotal + cgst + sgst + igst) };
}


export const suggestTaxMode = (vendor, ourState) => {
  if (!vendor?.gstin) return "none";
  if (!ourState || !vendor.state) return "intra";
  return vendor.state.trim().toLowerCase() === ourState.trim().toLowerCase() ? "intra" : "inter";
};
