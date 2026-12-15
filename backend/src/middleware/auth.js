import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { ApiError } from "../utils/ApiError.js";
import { USER_STATUS } from "../constants/roles.js";
import { permissionsFor } from "../lib/permissions.js";


export async function requireAuth(req, _res, next) {
  const result = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!result) throw ApiError.unauthorized();
  
  
  if (result.user.status && result.user.status !== USER_STATUS.ACTIVE) throw ApiError.forbidden("Your account is deactivated");
  req.user = result.user;
  
  req.user.permissions = await permissionsFor(result.user);
  req.session = result.session;
  next();
}





export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw ApiError.forbidden();
  next();
};
