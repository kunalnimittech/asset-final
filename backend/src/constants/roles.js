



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


export const DEFAULT_ROLE = ROLES.EMPLOYEE;


export const USER_STATUS = Object.freeze({ ACTIVE: "Active", INACTIVE: "Inactive" });



