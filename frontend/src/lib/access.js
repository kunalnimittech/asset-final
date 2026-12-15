import {
  BookOpen,
  Boxes,
  Code2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Inbox,
  ScanQrCode,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  ReceiptIndianRupee,
  ShoppingCart,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";

// Access: one role per user, and the permissions that role gives (plus
// whatever an admin gave or took away for that one person, in Setup → Users).
// The server sends the final list as user.permissions; every check here reads
// it. Keys match backend/src/constants/permissions.js. The backend checks
// again on every call: hiding a page is not security.

export const ROLE_LABELS = {
  admin: "Admin",
  employee: "Employee",
  manager: "Manager",
  procurer: "Procurer",
  technician: "Technician",
  asset_manager: "Asset manager",
  accountant: "Accountant",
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

/** May this person do it? (Admins may do everything.) */
export const can = (user, key) => user?.role === "admin" || Boolean(user?.permissions?.includes(key));
const any = (user, ...keys) => keys.some((k) => can(user, k));

/**
 * The menu, in SOW order. `level(user)` says how much of a module someone
 * gets, or null for none. Pages not built yet (`plan`) still go by role.
 */
export const MODULES = [
  {
    key: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    Icon: LayoutDashboard,
    summary: "Your overview: counts, recent activity and what needs attention.",
    level: () => "own",
  },
  {
    key: "requests",
    path: "/requests",
    label: "Requests",
    Icon: ClipboardList,
    summary: "Raise an asset request with products and quantities, and track its status and timeline.",
    level: (u) =>
      any(u, "requests.view_all", "requests.route", "requests.review")
        ? can(u, "requests.create")
          ? "full"
          : "view"
        : can(u, "requests.create")
          ? "own"
          : null,
  },
  {
    key: "approvals",
    path: "/approvals",
    label: "Approvals",
    Icon: ClipboardCheck,
    summary: "New requests waiting for a manager: pick who reviews each one.",
    level: (u) => (can(u, "requests.route") ? "full" : null),
  },
  {
    // Managers only: requests the admin sent them.
    key: "review",
    path: "/review",
    label: "To review",
    Icon: Inbox,
    summary: "Requests an admin sent you: assign what's in stock, ask the asset manager for the rest.",
    level: (u) => (u?.role === "manager" ? "full" : null),
  },
  {
    // Managers only: the people who report to them. Nothing new is recorded
    // here — it gathers what the other modules already hold, per person, so a
    // manager has one place to look instead of four lists filtered four ways.
    key: "team",
    path: "/team",
    label: "My team",
    Icon: Users,
    summary: "The people who report to you: what each of them holds, what's still open for them, and inviting somebody to join.",
    // "raise" rather than "view": reading their team is all of it except one
    // thing — a manager can raise an invitation, though only the person asked
    // can accept it, and only an admin moves anybody between teams.
    level: (u) => (u?.role === "manager" ? "raise" : null),
  },
  {
    // A problem with your laptop or software, with photos. Manager: their own
    // and their team's (read only). Admin: everyone's, and moves the status.
    key: "complaints",
    path: "/complaints",
    label: "Complaints",
    Icon: MessageSquareWarning,
    summary: "Report a problem with your laptop or software, with photos, and follow it until it's fixed.",
    level: (u) => (can(u, "complaints.manage") ? "full" : can(u, "complaints.view_all") ? "view" : can(u, "complaints.create") ? "own" : null),
  },
  {
    // Who to call when something breaks: brand service, centres and shops.
    key: "repair",
    path: "/repair-contacts",
    label: "Repair contacts",
    Icon: Wrench,
    summary: "The people who fix things, with their phone numbers: brand service, authorised centres and local shops.",
    level: (u) => (can(u, "repair.manage") ? "full" : can(u, "repair.view") ? "view" : null),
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
    level: (u) => (can(u, "assets.manage") ? "full" : any(u, "assets.view_all", "assets.labels") ? "view" : u?.role === "vendor" ? null : "own"),
  },
  {
    // Scan an asset's QR label (or type its code) -> everything about it.
    key: "scan",
    path: "/scan",
    label: "Scan",
    Icon: ScanQrCode,
    summary: "Scan an asset's label to see what it is, who has it, its warranty and history.",
    level: (u) => (can(u, "assets.scan") ? "full" : null),
  },
  {
    key: "inventory",
    path: "/inventory",
    label: "Inventory",
    Icon: Boxes,
    summary: "Stock levels, and the items managers asked for that aren't in stock yet.",
    level: (u) => (can(u, "requests.restock") ? "full" : can(u, "inventory.view") ? "view" : null),
  },
  {
    // The job, as opposed to the complaint. A technician sees only the jobs
    // given to them; a manager sees their team's, read only; whoever runs
    // work orders sees and raises every one of them.
    key: "work-orders",
    path: "/work-orders",
    label: "Work orders",
    Icon: Wrench,
    summary: "The jobs: who is fixing what, how far along it is, and what it cost.",
    level: (u) =>
      can(u, "workorders.manage") ? "full" : can(u, "workorders.view_all") ? "view" : can(u, "workorders.work") ? "own" : u?.role === "manager" ? "view" : null,
  },
  {
    key: "bills",
    path: "/bills",
    label: "Bills",
    Icon: ReceiptIndianRupee,
    summary: "What the people who fixed things charged us: their invoice, the GST on it, who approved it and when it was paid.",
    level: (u) => (can(u, "bills.manage") || can(u, "bills.approve") ? "full" : can(u, "bills.view") ? "view" : null),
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
    // How the app works, in plain Hinglish. Everyone signed in can read it.
    key: "docs",
    path: "/docs",
    label: "Guide",
    Icon: BookOpen,
    summary: "How each part of the app works, in simple words, with pictures.",
    level: () => "full",
  },
  {
    // The API, drawn from the server's own description of it.
    key: "developer",
    path: "/developer",
    label: "Developer",
    Icon: Code2,
    summary: "Every endpoint this app talks to, what it needs, and who may call it.",
    level: (u) => (can(u, "permissions.manage") ? "full" : null),
  },
  {
    key: "setup",
    path: "/setup",
    label: "Setup",
    Icon: UsersRound,
    summary: "Users and roles, departments, job titles, categories, products and vendors.",
    level: (u) => (can(u, "users.manage") ? "full" : can(u, "permissions.manage") ? "view" : null),
  },
];

export const moduleByKey = (key) => MODULES.find((m) => m.key === key);

/** Prices and costs (the API also removes them for everyone else). */
export const canSeePrices = (user) => can(user, "prices.view");

/** Can raise a request. */
export const canRaiseRequest = (user) => can(user, "requests.create");

/** How much of a module this person gets, or null for none. */
export function accessFor(user, key) {
  const m = moduleByKey(key);
  if (!m || !user) return null;
  return m.level ? m.level(user) : (m.access?.[user.role] ?? null);
}

/** The modules this person can open, in menu order. */
export const modulesFor = (user) => MODULES.filter((m) => accessFor(user, m.key));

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
