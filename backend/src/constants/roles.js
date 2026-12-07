// The roles of Asset Management 2.0 (SOW + employee-flow doc), plus Manager:
// the person an employee reports to, who reviews their requests.
// Each user has exactly one role (RBAC). These keys match ROLE.key in the
// database; the ROLE table holds the display name and description.
export const ROLES = Object.freeze({
  ADMIN: "admin",
  EMPLOYEE: "employee",
  MANAGER: "manager",
  PROCURER: "procurer",
  TECHNICIAN: "technician",
  ASSET_MANAGER: "asset_manager",
  VENDOR: "vendor",
});

export const ALL_ROLES = Object.values(ROLES);

// New sign-ups start as Employee; an admin changes the role in Setup → Users.
export const DEFAULT_ROLE = ROLES.EMPLOYEE;

// USER.status. Inactive users can't sign in (see lib/auth.js).
export const USER_STATUS = Object.freeze({ ACTIVE: "Active", INACTIVE: "Inactive" });

// Who sees every request, not just their own (access.js "full"/"view" on Requests).
export const SEES_ALL_REQUESTS = [ROLES.ADMIN, ROLES.PROCURER, ROLES.ASSET_MANAGER];
// Assets (hardware + software licences), matching the Assets row in access.js:
// these hand out laptops and licence seats...
export const MANAGES_ASSETS = [ROLES.ADMIN, ROLES.PROCURER, ROLES.ASSET_MANAGER];
// ...these see every asset (technician read-only)...
export const SEES_ALL_ASSETS = [...MANAGES_ASSETS, ROLES.TECHNICIAN];
// ...and everyone who can open Assets at all (employee: only their own).
export const ASSETS_ROLES = [...SEES_ALL_ASSETS, ROLES.EMPLOYEE, ROLES.MANAGER];
// Who can scan a label / open an asset's card (any asset). Matches the Scan row in access.js.
export const CAN_SCAN = [ROLES.ADMIN, ROLES.MANAGER, ROLES.PROCURER, ROLES.ASSET_MANAGER];

// Who sees prices and costs (product price, request totals, purchase cost).
// Everyone else, employees included, gets the same data with prices removed by
// the API itself, not just hidden on screen.
export const SEES_PRICES = [ROLES.ADMIN, ROLES.PROCURER, ROLES.ASSET_MANAGER];
export const seesPrices = (user) => SEES_PRICES.includes(user?.role);

// Complaints: everyone here can raise one about their own things. An admin
// sees all of them and changes their status; a manager sees their own and
// those of the people who report to them; anyone else only their own.
export const COMPLAINT_ROLES = [ROLES.EMPLOYEE, ROLES.MANAGER, ROLES.ADMIN];

// Who can raise a request (a manager needs things too; another manager reviews it).
export const CAN_RAISE_REQUEST = [ROLES.EMPLOYEE, ROLES.MANAGER, ROLES.ADMIN, ROLES.PROCURER];
