import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { ApiError } from "../utils/ApiError.js";
import { USER_STATUS } from "../constants/roles.js";
import { permissionsFor } from "../lib/permissions.js";

// Attaches req.user / req.session, or 401s if not signed in.
export async function requireAuth(req, _res, next) {
  const result = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!result) throw ApiError.unauthorized();
  // Sessions are deleted when an admin deactivates someone; this also covers
  // any request already in flight.
  if (result.user.status && result.user.status !== USER_STATUS.ACTIVE) throw ApiError.forbidden("Your account is deactivated");
  req.user = result.user;
  // What they may do: role defaults + what an admin gave or took away.
  req.user.permissions = await permissionsFor(result.user);
  req.session = result.session;
  next();
}

// Use after requireAuth: requireRole(ROLES.MANAGER). Most routes check a
// permission instead (requirePermission in lib/permissions.js); a role check
// is for what comes from who you are (a manager's review queue and team).
// The frontend hiding a menu item is not security.
export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw ApiError.forbidden();
  next();
};
