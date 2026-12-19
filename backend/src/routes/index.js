import { Router } from "express";
import healthRoutes from "../modules/health/health.routes.js";
import userRoutes from "../modules/users/user.routes.js";
import roleRoutes from "../modules/roles/role.routes.js";
import productRoutes from "../modules/products/product.routes.js";
import requestRoutes from "../modules/requests/request.routes.js";
import assetRoutes from "../modules/assets/asset.routes.js";
import complaintRoutes from "../modules/complaints/complaint.routes.js";
import workOrderRoutes from "../modules/work-orders/work-order.routes.js";
import billRoutes from "../modules/bills/bill.routes.js";
import vendorRoutes from "../modules/vendors/vendor.routes.js";
import budgetRoutes from "../modules/budgets/budget.routes.js";
import procurementRoutes from "../modules/procurement/procurement.routes.js";
import vendorPortalRoutes from "../modules/procurement/vendor-portal.routes.js";
import activityRoutes from "../modules/activity/activity.routes.js";
import teamRoutes from "../modules/team/team.routes.js";
import permissionRoutes from "../modules/permissions/permission.routes.js";
import repairRoutes from "../modules/repair/repair.routes.js";
import notificationRoutes from "../modules/notifications/notification.routes.js";
import countRoutes from "../modules/counts/count.routes.js";
import maintenanceRoutes from "../modules/maintenance/maintenance.routes.js";
import docsRoutes from "../modules/docs/docs.routes.js";


const router = Router();

router.use("/health", healthRoutes);
router.use("/users", userRoutes);
router.use("/roles", roleRoutes);
router.use("/products", productRoutes);
router.use("/requests", requestRoutes);
router.use("/assets", assetRoutes);
router.use("/complaints", complaintRoutes);
router.use("/work-orders", workOrderRoutes);
router.use("/bills", billRoutes);
router.use("/vendors", vendorRoutes);
router.use("/budgets", budgetRoutes);
router.use("/procurements", procurementRoutes);

router.use("/my-orders", vendorPortalRoutes);
router.use("/permissions", permissionRoutes);
router.use("/repair-contacts", repairRoutes);
router.use("/notifications", notificationRoutes);
router.use("/counts", countRoutes);
router.use("/maintenance", maintenanceRoutes);
router.use("/activity", activityRoutes);
router.use("/team", teamRoutes);

router.use("/", docsRoutes);

export default router;
