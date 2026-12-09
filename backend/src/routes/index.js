import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";
import userRoutes from "../modules/users/user.routes.js";
import roleRoutes from "../modules/roles/role.routes.js";
import productRoutes from "../modules/products/product.routes.js";
import requestRoutes from "../modules/requests/request.routes.js";
import assetRoutes from "../modules/assets/asset.routes.js";
import complaintRoutes from "../modules/complaints/complaint.routes.js";
import permissionRoutes from "../modules/permissions/permission.routes.js";
import technicianRoutes from "../modules/technicians/technician.routes.js";
import notificationRoutes from "../modules/notifications/notification.routes.js";
import countRoutes from "../modules/counts/count.routes.js";
import docsRoutes from "../modules/docs/docs.routes.js";

// Register every module here. New module = one new line.
const router = Router();

router.use("/health", healthRoutes);
router.use("/users", userRoutes);
router.use("/roles", roleRoutes);
router.use("/products", productRoutes);
router.use("/requests", requestRoutes);
router.use("/assets", assetRoutes);
router.use("/complaints", complaintRoutes);
router.use("/permissions", permissionRoutes);
router.use("/technicians", technicianRoutes);
router.use("/notifications", notificationRoutes);
router.use("/counts", countRoutes);
// /api/docs and /api/openapi.json — mounted at the root of /api, not under a name.
router.use("/", docsRoutes);

export default router;
