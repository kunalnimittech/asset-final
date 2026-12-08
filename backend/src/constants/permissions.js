import { ROLES } from "./roles.js";

// Permissions: one small thing someone may do. Each role has a default set
// (ROLE_PERMISSIONS, below: what that role could do before permissions
// existed, so nobody's access changed on the day they arrived). On top of
// that an admin can give one person an extra permission, or take one of
// their role's away (USER_PERMISSION rows, optionally until a date).
//
//   effective = role defaults + granted to this person - revoked from this person
//
// Admins always have every permission. "Own" records (your requests, your
// assets, your complaints) and a manager's team need no permission: they come
// from who you are, not from this list.
//
// risk: how carefully to hand it out (shown in Setup). low | medium | high.

export const PERMISSIONS = Object.freeze([
  // Requests
  { key: "requests.create", group: "Requests", label: "Raise requests", hint: "Ask for laptops and software", risk: "low" },
  { key: "requests.view_all", group: "Requests", label: "See everyone's requests", hint: "Not just their own", risk: "medium" },
  { key: "requests.route", group: "Requests", label: "Approvals", hint: "Send new requests to a manager, handle managers' own requests", risk: "high" },
  { key: "requests.review", group: "Requests", label: "Act on any request", hint: "Assign from stock, ask for stock or reject, on any open request", risk: "high" },
  { key: "requests.restock", group: "Requests", label: "Add stock for requests", hint: "Enter serial numbers or seats when stock arrives; it goes straight to the person", risk: "medium" },
  // Assets & inventory
  { key: "assets.view_all", group: "Assets & inventory", label: "See all assets", hint: "Every laptop, licence and who holds it", risk: "low" },
  { key: "assets.manage", group: "Assets & inventory", label: "Hand out and take back", hint: "Give or take back laptops and software seats", risk: "high" },
  { key: "assets.scan", group: "Assets & inventory", label: "Scan labels", hint: "Scan a QR label to open any asset's card", risk: "low" },
  { key: "assets.labels", group: "Assets & inventory", label: "Print labels", hint: "QR labels for every asset", risk: "low" },
  { key: "inventory.view", group: "Assets & inventory", label: "See inventory", hint: "Stock levels and what's waiting on stock", risk: "low" },
  { key: "prices.view", group: "Assets & inventory", label: "See prices", hint: "Product prices, request totals and purchase cost", risk: "medium" },
  // Complaints
  { key: "complaints.create", group: "Complaints", label: "Raise complaints", hint: "Report a problem with their own laptop or software", risk: "low" },
  { key: "complaints.view_all", group: "Complaints", label: "See all complaints", hint: "Everyone's, not just their own and their team's", risk: "low" },
  { key: "complaints.manage", group: "Complaints", label: "Handle complaints", hint: "Change status and priority, resolve with a note, remove photos", risk: "medium" },
  { key: "complaints.assign", group: "Complaints", label: "Send for repair", hint: "Decide who fixes it: someone in-house, or a technician from the directory", risk: "medium" },
  { key: "technicians.view", group: "Complaints", label: "See the technician list", hint: "Names and phone numbers of the people who fix things", risk: "low" },
  { key: "technicians.manage", group: "Complaints", label: "Edit the technician list", hint: "Add and change technicians and their phone numbers", risk: "low" },
  // Setup
  { key: "users.manage", group: "Setup", label: "Manage users", hint: "Add people, change roles and managers, deactivate", risk: "high" },
  { key: "permissions.manage", group: "Setup", label: "Manage permissions", hint: "Give and take away permissions. Admins only", risk: "high" },
]);

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
export const isPermission = (key) => PERMISSION_KEYS.includes(key);

// Never given to one person: whoever holds it can give themselves anything.
export const ADMIN_ONLY = Object.freeze(["permissions.manage"]);

// What each role can do by default.
export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.ADMIN]: PERMISSION_KEYS,
  [ROLES.EMPLOYEE]: ["requests.create", "complaints.create"],  // Fixes things: sees the directory and handles the complaints sent their way.
  [ROLES.TECHNICIAN]: ["assets.view_all", "assets.labels", "inventory.view", "technicians.view", "complaints.view_all"],
  [ROLES.MANAGER]: ["requests.create", "complaints.create", "assets.scan"],
  [ROLES.ASSET_MANAGER]: [
    "requests.view_all",
    "requests.restock",
    "assets.view_all",
    "assets.manage",
    "assets.scan",
    "assets.labels",
    "inventory.view",
    "prices.view",
    "technicians.view",
  ],
  [ROLES.PROCURER]: [
    "requests.create",
    "requests.view_all",
    "assets.view_all",
    "assets.manage",
    "assets.scan",
    "assets.labels",
    "inventory.view",
    "prices.view",
  ],
  [ROLES.VENDOR]: [],
});

export const roleDefaults = (role) => ROLE_PERMISSIONS[role] ?? [];

export const EFFECT = Object.freeze({ GRANT: "grant", REVOKE: "revoke" });
