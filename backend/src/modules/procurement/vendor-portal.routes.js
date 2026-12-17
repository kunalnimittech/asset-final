import { Router } from "express";
import * as po from "./po.service.js";
import * as deliveries from "./delivery.service.js";
import { requirePortalVendor } from "../vendors/vendor.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";
import { oneDocument } from "../../middleware/upload.js";

const router = Router();

router.use(requireAuth);





router.use(requirePermission("po.own_view"), async (req, _res, next) => {
  req.vendor = await requirePortalVendor(req.user);
  next();
});

const scope = (req) => ({ vendor: req.vendor });

router.get("/", async (req, res) => res.json(await po.listForVendor(req.vendor)));

router.get("/:id", async (req, res) => res.json(await po.getById(req.params.id, req.user, { vendorId: req.vendor.id })));


router.post("/:id/respond", requirePermission("po.own_respond"), async (req, res) => res.json(await po.vendorRespond(req.params.id, req.user, req.vendor, req.body)));


router.post("/:id/deliveries", requirePermission("delivery.create"), async (req, res) =>
  res.status(201).json(await deliveries.create(req.params.id, req.user, scope(req), req.body)),
);
router.patch("/deliveries/:deliveryId", requirePermission("delivery.create"), async (req, res) =>
  res.json(await deliveries.update(req.params.deliveryId, req.user, scope(req), req.body)),
);
router.post("/deliveries/:deliveryId/attachments", requirePermission("delivery.create"), oneDocument("file"), async (req, res) =>
  res.status(201).json(await deliveries.attach(req.params.deliveryId, req.user, req.file, scope(req))),
);
router.delete("/deliveries/:deliveryId/attachments/:fileId", requirePermission("delivery.create"), async (req, res) => {
  await deliveries.detach(req.params.deliveryId, req.params.fileId, req.user, scope(req));
  res.status(204).end();
});

export default router;
