import { ROLES } from "./roles.js";















export const PERMISSIONS = Object.freeze([
  
  { key: "requests.create", group: "Requests", label: "Raise requests", hint: "Ask for laptops and software", risk: "low" },
  { key: "requests.view_all", group: "Requests", label: "See everyone's requests", hint: "Not just their own", risk: "medium" },
  { key: "requests.route", group: "Requests", label: "Approvals", hint: "Send new requests to a manager, handle managers' own requests", risk: "high" },
  { key: "requests.review", group: "Requests", label: "Act on any request", hint: "Assign from stock, ask for stock or reject, on any open request", risk: "high" },
  { key: "requests.restock", group: "Requests", label: "Add stock for requests", hint: "Enter serial numbers or seats when stock arrives; it goes straight to the person", risk: "medium" },
  
  { key: "assets.view_all", group: "Assets & inventory", label: "See all assets", hint: "Every laptop, licence and who holds it", risk: "low" },
  { key: "assets.manage", group: "Assets & inventory", label: "Hand out and take back", hint: "Give or take back laptops and software seats", risk: "high" },
  { key: "assets.scan", group: "Assets & inventory", label: "Scan labels", hint: "Scan a QR label to open any asset's card", risk: "low" },
  { key: "assets.labels", group: "Assets & inventory", label: "Print labels", hint: "QR labels for every asset", risk: "low" },
  { key: "inventory.view", group: "Assets & inventory", label: "See inventory", hint: "Stock levels and what's waiting on stock", risk: "low" },
  { key: "prices.view", group: "Assets & inventory", label: "See prices", hint: "Product prices, request totals and purchase cost", risk: "medium" },
  { key: "inventory.reorder", group: "Assets & inventory", label: "Set reorder levels", hint: "The stock level at which a product goes on the buy list", risk: "low" },
  { key: "catalog.manage", group: "Assets & inventory", label: "Add to the catalogue", hint: "New categories and products, their price, warranty and service plan", risk: "medium" },
  
  { key: "vendors.view", group: "Purchasing", label: "See the vendors", hint: "Who we buy from, their GST number and payment terms", risk: "low" },
  { key: "vendors.manage", group: "Purchasing", label: "Edit the vendors", hint: "Add and change vendors, and switch their portal login on or off", risk: "medium" },
  { key: "po.view", group: "Purchasing", label: "See purchase orders", hint: "Every order, what it cost and where it has reached", risk: "medium" },
  { key: "po.create", group: "Purchasing", label: "Raise purchase orders", hint: "Build an order from the buy list and send it for approval", risk: "high" },
  { key: "po.approve", group: "Purchasing", label: "Approve purchase orders", hint: "Pass an order against a budget, or send it back", risk: "high" },
  { key: "budget.view", group: "Purchasing", label: "See the budgets", hint: "What was allocated, committed and spent", risk: "medium" },
  { key: "budget.manage", group: "Purchasing", label: "Manage the budgets", hint: "Create budget heads and change what they hold", risk: "high" },
  { key: "grn.receive", group: "Purchasing", label: "Receive goods", hint: "Count what arrived, reject what's damaged, and turn the rest into stock", risk: "high" },
  { key: "delivery.record", group: "Purchasing", label: "Record a dispatch for a vendor", hint: "Fill the delivery details for a vendor who isn't on the portal", risk: "medium" },
  
  { key: "po.own_view", group: "Vendor portal", label: "See their own orders", hint: "A vendor sees the orders placed with them, and nothing else", risk: "low" },
  { key: "po.own_respond", group: "Vendor portal", label: "Accept or decline an order", hint: "A vendor accepts, declines, or proposes another date", risk: "low" },
  { key: "delivery.create", group: "Vendor portal", label: "Fill their own dispatch", hint: "Transporter, vehicle number, LR number and their invoice", risk: "low" },
  
  { key: "complaints.create", group: "Complaints", label: "Raise complaints", hint: "Report a problem with their own laptop or software", risk: "low" },
  { key: "complaints.view_all", group: "Complaints", label: "See all complaints", hint: "Everyone's, not just their own and their team's", risk: "low" },
  { key: "complaints.manage", group: "Complaints", label: "Handle complaints", hint: "Change status and priority, resolve with a note, remove photos", risk: "medium" },
  { key: "complaints.assign", group: "Complaints", label: "Send for repair", hint: "Raise a work order off a complaint and hand it to whoever fixes it", risk: "medium" },
  { key: "repair.view", group: "Complaints", label: "See the repair contacts", hint: "Names and phone numbers of the people who fix things", risk: "low" },
  { key: "repair.manage", group: "Complaints", label: "Edit the repair contacts", hint: "Add and change repair contacts and their phone numbers", risk: "low" },
  
  { key: "workorders.work", group: "Work orders", label: "Do the work", hint: "Work on the jobs given to them: start, hold, finish with a note", risk: "low" },
  { key: "workorders.view_all", group: "Work orders", label: "See all work orders", hint: "Everyone's jobs, not just the ones given to them", risk: "low" },
  { key: "workorders.manage", group: "Work orders", label: "Raise and assign work orders", hint: "Decide who fixes what, set a due date, cancel a job", risk: "medium" },
  
  { key: "bills.view", group: "Bills", label: "See the bills", hint: "What repairs cost and what has been paid", risk: "medium" },
  {
    key: "bills.manage",
    group: "Bills",
    label: "Raise and pay bills",
    hint: "Enter what a repair contact charged, attach their invoice, record the payment",
    risk: "high",
  },
  { key: "bills.approve", group: "Bills", label: "Approve bills for payment", hint: "Sign off a bill before the accountant pays it", risk: "high" },
  { key: "maintenance.view", group: "Work orders", label: "See the maintenance calendar", hint: "Which asset is due for service, and when", risk: "low" },
  { key: "maintenance.manage", group: "Work orders", label: "Plan maintenance", hint: "Set up AMC and service schedules on an asset, and raise the work order when one falls due", risk: "medium" },
  { key: "notices.send", group: "Setup", label: "Send an announcement", hint: "A message that lands in everybody's bell at once", risk: "medium" },
  { key: "users.manage", group: "Setup", label: "Manage users", hint: "Add people, change roles and managers, deactivate", risk: "high" },
  { key: "permissions.manage", group: "Setup", label: "Manage permissions", hint: "Give and take away permissions. Admins only", risk: "high" },
]);

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
export const isPermission = (key) => PERMISSION_KEYS.includes(key);


export const ADMIN_ONLY = Object.freeze(["permissions.manage"]);


export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.ADMIN]: PERMISSION_KEYS,
  [ROLES.EMPLOYEE]: ["requests.create", "complaints.create"],
  
  
  
  
  
  [ROLES.TECHNICIAN]: ["assets.view_all", "assets.labels", "repair.view", "workorders.work", "complaints.create", "maintenance.view", "maintenance.manage"],
  [ROLES.MANAGER]: ["requests.create", "complaints.create", "assets.scan"],
  [ROLES.ASSET_MANAGER]: [
    "requests.view_all",
    "requests.restock",
    "assets.view_all",
    "assets.manage",
    "assets.scan",
    "assets.labels",
    "inventory.view",
    "inventory.reorder",
    "catalog.manage",
    "prices.view",
    "repair.view",
    "workorders.view_all",
    "workorders.manage",
    "maintenance.view",
    "maintenance.manage",
    
    
    "vendors.view",
    "vendors.manage",
    "po.view",
    "po.create",
    "grn.receive",
    "delivery.record",
  ],
  [ROLES.ACCOUNTANT]: [
    "bills.view",
    "bills.manage",
    
    "vendors.view",
    "po.view",
    "budget.view",
    "assets.view_all",
    "assets.scan",
    "inventory.view",
    "prices.view",
    "repair.view",
    "workorders.view_all",
    "maintenance.view",
    "requests.create",
    "complaints.create",
  ],
  
  
  [ROLES.PROCURER]: [
    "requests.create",
    "requests.view_all",
    "assets.view_all",
    "assets.manage",
    "assets.scan",
    "assets.labels",
    "inventory.view",
    "inventory.reorder",
    "catalog.manage",
    "prices.view",
    "vendors.view",
    "vendors.manage",
    "po.view",
    "po.create",
    "grn.receive",
    "delivery.record",
    "maintenance.view",
    "maintenance.manage",
    "repair.view",
  ],
  
  
  [ROLES.VENDOR]: ["po.own_view", "po.own_respond", "delivery.create"],
});

export const roleDefaults = (role) => ROLE_PERMISSIONS[role] ?? [];

export const EFFECT = Object.freeze({ GRANT: "grant", REVOKE: "revoke" });
