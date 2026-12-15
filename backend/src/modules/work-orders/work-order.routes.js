import { Router } from "express";
import * as workOrders from "./work-order.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";








const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => res.json(await workOrders.list(req.user)));


router.post("/", requirePermission("workorders.manage", "complaints.assign"), async (req, res) =>
  res.status(201).json(await workOrders.create(req.user, req.body)),
);
router.get("/:id", async (req, res) => res.json(await workOrders.getById(req.params.id, req.user)));

router.patch("/:id", async (req, res) => res.json(await workOrders.update(req.params.id, req.user, req.body)));

router.post("/:id/reassign", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.reassign(req.params.id, req.user, req.body)),
);

router.post("/:id/cancel", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.cancel(req.params.id, req.user, req.body)),
);
router.post("/:id/send-to-accounts", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.sendToAccounts(req.params.id, req.user, req.body)),
);
router.post("/:id/unsend-from-accounts", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.unsendFromAccounts(req.params.id, req.user, req.body)),
);

export default router;
