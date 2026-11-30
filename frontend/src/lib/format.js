// Display helpers shared by the request pages and the dashboard.

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** ₹1,14,900 — prices are INR (Decimal from the API arrives as a string). */
export const formatINR = (value) => inr.format(Number(value) || 0);

export const formatDate = (value) => (value ? day.format(new Date(value)) : "—");

export const formatDateTime = (value) => (value ? dayTime.format(new Date(value)) : "—");

/**
 * Colour family for a request status. Requested waits on someone (amber),
 * In Progress is moving (accent), Completed is done (green), Rejected is red.
 */
export function statusTone(status) {
  switch (status) {
    case "Requested":
      return "wait";
    case "In Progress":
      return "busy";
    case "Completed":
    case "Approved":
      return "ok";
    case "Rejected":
    case "Expired":
      return "bad";
    // Hardware: free to hand out (green), with someone (accent), being fixed (amber).
    case "In stock":
      return "ok";
    case "Assigned":
      return "busy";
    case "In repair":
      return "wait";
    default:
      return "muted";
  }
}
