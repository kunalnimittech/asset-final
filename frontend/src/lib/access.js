import {
  BookOpen,
  Boxes,
  Code2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Inbox,
  IndianRupee,
  ListPlus,
  ScanQrCode,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  ReceiptIndianRupee,
  ShoppingCart,
  Store,
  Truck,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";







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






export const LEVEL_LABELS = {
  full: "Full access",
  own: "Your own records only",
  view: "View only",
  raise: "Raise only",
};


export const can = (user, key) => user?.role === "admin" || Boolean(user?.permissions?.includes(key));
const any = (user, ...keys) => keys.some((k) => can(user, k));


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
    
    key: "review",
    path: "/review",
    label: "To review",
    Icon: Inbox,
    summary: "Requests an admin sent you: assign what's in stock, ask the asset manager for the rest.",
    level: (u) => (u?.role === "manager" ? "full" : null),
  },
  {
    
    
    
    key: "team",
    path: "/team",
    label: "My team",
    Icon: Users,
    summary: "The people who report to you: what each of them holds, what's still open for them, and inviting somebody to join.",
    
    
    
    level: (u) => (u?.role === "manager" ? "raise" : null),
  },
  {
    
    
    key: "complaints",
    path: "/complaints",
    label: "Complaints",
    Icon: MessageSquareWarning,
    summary: "Report a problem with your laptop or software, with photos, and follow it until it's fixed.",
    level: (u) => (can(u, "complaints.manage") ? "full" : can(u, "complaints.view_all") ? "view" : can(u, "complaints.create") ? "own" : null),
  },
  {
    
    key: "repair",
    path: "/repair-contacts",
    label: "Repair contacts",
    Icon: Wrench,
    summary: "The people who fix things, with their phone numbers: brand service, authorised centres and local shops.",
    level: (u) => (can(u, "repair.manage") ? "full" : can(u, "repair.view") ? "view" : null),
  },
  {
    
    key: "buy-list",
    path: "/buy-list",
    label: "Buy list",
    Icon: ListPlus,
    summary: "What to buy: lines a manager forwarded, and products that fell below their reorder level.",
    level: (u) => (can(u, "po.create") ? "full" : any(u, "po.view", "grn.receive") ? "view" : null),
  },
  {
    key: "procurements",
    path: "/procurements",
    label: "Purchase orders",
    Icon: ShoppingCart,
    summary: "What we have ordered: the vendor, the budget it came out of, what arrived and what is still due.",
    level: (u) => (can(u, "po.create") ? "full" : any(u, "po.approve", "grn.receive") ? "full" : can(u, "po.view") ? "view" : null),
  },
  {
    
    key: "my-orders",
    path: "/my-orders",
    label: "My orders",
    Icon: Truck,
    summary: "The orders placed with you: accept them, send us the dispatch details, and follow the payment.",
    level: (u) => (can(u, "po.own_view") ? "full" : null),
  },
  {
    key: "vendors",
    path: "/vendors",
    label: "Vendors",
    Icon: Store,
    summary: "Who we buy from: their GST number, payment terms, lead time and whether they fill their own dispatches.",
    level: (u) => (can(u, "vendors.manage") ? "full" : can(u, "vendors.view") ? "view" : null),
  },
  {
    key: "budgets",
    path: "/budgets",
    label: "Budgets",
    Icon: IndianRupee,
    summary: "What each budget head holds, what is committed against it and what is left.",
    level: (u) => (can(u, "budget.manage") ? "full" : can(u, "budget.view") ? "view" : null),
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
    
    key: "docs",
    path: "/docs",
    label: "Guide",
    Icon: BookOpen,
    summary: "How each part of the app works, in simple words, with pictures.",
    level: () => "full",
  },
  {
    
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


export const canSeePrices = (user) => can(user, "prices.view");


export const canRaiseRequest = (user) => can(user, "requests.create");


export function accessFor(user, key) {
  const m = moduleByKey(key);
  if (!m || !user) return null;
  return m.level ? m.level(user) : (m.access?.[user.role] ?? null);
}


export const modulesFor = (user) => MODULES.filter((m) => accessFor(user, m.key));

const TITLES = {
  ...Object.fromEntries(MODULES.map((m) => [m.path, m.label])),
  "/profile": "Profile",
  "/settings": "Settings",
  "/asset": "Asset",
  "/labels": "Asset labels",
};


export const pageTitleFor = (pathname) =>
  TITLES[pathname] ?? Object.entries(TITLES).find(([path]) => pathname.startsWith(`${path}/`))?.[1] ?? "NimitTech Assets";


export const isManager = (person) => person?.role === "manager";
