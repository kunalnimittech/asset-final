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
  ACCOUNTANT: "accountant",
  VENDOR: "vendor",
});

export const ALL_ROLES = Object.values(ROLES);

// New sign-ups start as Employee; an admin changes the role in Setup → Users.
export const DEFAULT_ROLE = ROLES.EMPLOYEE;

// USER.status. Inactive users can't sign in (see lib/auth.js).
export const USER_STATUS = Object.freeze({ ACTIVE: "Active", INACTIVE: "Inactive" });

// What each role may do now lives in constants/permissions.js (ROLE_PERMISSIONS),
// and an admin can change it per person in Setup → Users.
