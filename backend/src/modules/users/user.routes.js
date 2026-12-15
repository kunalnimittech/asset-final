import { Router } from "express";
import * as ctrl from "./user.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

const router = Router();


router.get("/me", requireAuth, ctrl.me);


router.use(requireAuth);
router.get("/", requirePermission("users.manage", "permissions.manage"), ctrl.list);
router.get("/:id", requirePermission("users.manage", "permissions.manage"), ctrl.getOne);
router.post("/", requirePermission("users.manage"), ctrl.create);
router.patch("/:id", requirePermission("users.manage"), ctrl.update);
router.delete("/:id", requirePermission("users.manage"), ctrl.remove);

export default router;
