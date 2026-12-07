import {
  Boxes,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Inbox,
  ScanQrCode,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  ShoppingCart,
  SlidersHorizontal,
  UsersRound,
  Wrench,
} from "lucide-react";

// Role-based access (RBAC): one role per user, checked on every page.
// Source: SOW "Roles and access" table and the build guide, Part 5.
// Keys match ROLE.key in the database (backend/src/constants/roles.js).

export const ROLE_LABELS = {
  admin: "Admin",
  employee: "Employee",
  manager: "Manager",
  procurer: "Procurer",
  technician: "Technician",
  asset_manager: "Asset manager",
  vendor: "Vendor",
};

export const roleLabel = (key) => ROLE_LABELS[key] ?? key;

// What a role can do in a module. Absent = no access (no menu item, page blocked).
//   full  – everything in the module
//   own   – only their own records
//   view  – read only
//   raise – can create (e.g. raise a work order) but not manage
export const LEVEL_LABELS = {
  full: "Full access",
  own: "Your own records only",
  view: "View only",
  raise: "Raise only",
};

/**
 * The menu, in SOW order. `access` per role comes straight from the SOW table
 * for Admin, Employee, Procurer and Technician.
 * Asset manager and Vendor are in the employee-flow doc but not in the SOW
 * table yet; their rows below are a starting assumption, pending decision.
 */
export const MODULES = [
  {
    key: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    Icon: LayoutDashboard,
    summary: "Your overview: counts, recent activity and what needs attention.",
    access: { admin: "full", manager: "own", employee: "own", procurer: "full", technician: "full", asset_manager: "full", vendor: "own" },
  },
  {
    key: "requests",
    path: "/requests",
    label: "Requests",
    Icon: ClipboardList,
    summary: "Raise an asset request with products and quantities, and track its status and timeline.",
    access: { admin: "full", manager: "own", employee: "own", procurer: "full", asset_manager: "view" },
  },
  {
    key: "approvals",
    path: "/approvals",
    label: "Approvals",
    Icon: ClipboardCheck,
    summary: "New requests waiting for a manager: pick who reviews each one.",
    access: { admin: "full" },
  },
  {
    // Managers only: requests the admin sent them.
    key: "review",
    path: "/review",
    label: "To review",
    Icon: Inbox,
    summary: "Requests an admin sent you: assign what's in stock, ask the asset manager for the rest.",
    access: { manager: "full" },
  },
  {
    // A problem with your laptop or software, with photos. Manager: their own
    // and their team's (read only). Admin: everyone's, and moves the status.
    key: "complaints",
    path: "/complaints",
    label: "Complaints",
    Icon: MessageSquareWarning,
    summary: "Report a problem with your laptop or software, with photos, and follow it until it's fixed.",
    access: { admin: "full", manager: "own", employee: "own" },
  },
  {
    key: "procurements",
    path: "/procurements",
    label: "Procurements",
    Icon: ShoppingCart,
    summary: "Raise purchase orders per vendor, receive goods and record invoices.",
    plan: "Phase 1 — procurement and invoices.",
    access: { admin: "full", procurer: "full" },
  },
  {
    key: "assets",
    path: "/assets",
    label: "Assets",
    Icon: Package,
    summary: "Every asset with its owner, status, warranty, work orders and history.",
    plan: "Iteration 1 — your own assets view; the full register follows.",
    access: { admin: "full", manager: "own", employee: "own", procurer: "full", technician: "view", asset_manager: "full" },
  },
  {
    // Scan an asset's QR label (or type its code) -> everything about it.
    key: "scan",
    path: "/scan",
    label: "Scan",
    Icon: ScanQrCode,
    summary: "Scan an asset's label to see what it is, who has it, its warranty and history.",
    access: { admin: "full", manager: "full", procurer: "full", asset_manager: "full" },
  },
  {
    key: "inventory",
    path: "/inventory",
    label: "Inventory",
    Icon: Boxes,
    summary: "Stock levels, and the items managers asked for that aren't in stock yet.",
    access: { admin: "full", procurer: "view", technician: "view", asset_manager: "full" },
  },
  {
    key: "work-orders",
    path: "/work-orders",
    label: "Work orders",
    Icon: Wrench,
    summary: "Raise and close repair and inspection work orders.",
    plan: "Phase 2 — inventory and work orders.",
    access: { admin: "full", technician: "full", asset_manager: "full" },
  },
  {
    key: "maintenance",
    path: "/maintenance",
    label: "Preventive maintenance",
    Icon: CalendarClock,
    summary: "Scheduled maintenance that raises work orders when an asset is due.",
    plan: "Phase 2 — schedules.",
    access: { admin: "full", technician: "full", asset_manager: "full" },
  },
  {
    key: "setup",
    path: "/setup",
    label: "Setup",
    Icon: UsersRound,
    summary: "Users and roles, departments, job titles, categories, products and vendors.",
    access: { admin: "full" },
  },
  {
    key: "preferences",
    path: "/preferences",
    label: "App preferences",
    Icon: SlidersHorizontal,
    summary: "Company name, default tax, currency and email notifications.",
    plan: "Phase 5 — settings to be confirmed.",
    access: { admin: "full" },
  },
];

export const moduleByKey = (key) => MODULES.find((m) => m.key === key);

/**
 * Who sees prices and costs (matches SEES_PRICES on the backend, which also
 * removes them from its responses for everyone else).
 */
export const canSeePrices = (role) => ["admin", "procurer", "asset_manager"].includes(role);

/** Who can raise a request (matches CAN_RAISE_REQUEST on the backend). */
export const canRaiseRequest = (role) => ["employee", "manager", "admin", "procurer"].includes(role);

/** The access level a role has in a module, or null for none. */
export const accessFor = (role, key) => moduleByKey(key)?.access[role] ?? null;

/** The modules a role can open, in menu order. */
export const modulesFor = (role) => MODULES.filter((m) => m.access[role]);

const TITLES = {
  ...Object.fromEntries(MODULES.map((m) => [m.path, m.label])),
  "/profile": "Profile",
  "/settings": "Settings",
  "/asset": "Asset",
  "/labels": "Asset labels",
};

/**
 * The page name for a signed-in path: the top bar and the browser tab.
 * Exact match first, then the section a sub-page belongs to (/requests/12 -> Requests).
 */
export const pageTitleFor = (pathname) =>
  TITLES[pathname] ?? Object.entries(TITLES).find(([path]) => pathname.startsWith(`${path}/`))?.[1] ?? "NimitTech Assets";

/** People who can review requests and have people report to them. */
export const isManager = (person) => person?.role === "manager";
