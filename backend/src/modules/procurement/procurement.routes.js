import { Router } from "express";
import * as po from "./po.service.js";
import * as deliveries from "./delivery.service.js";
import * as grns from "./grn.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";
import { oneDocument } from "../../middleware/upload.js";

const router = Router();

router.use(requireAuth);

const sees = requirePermission("po.view", "po.create", "po.approve", "grn.receive");
const raises = requirePermission("po.create");


router.get("/buy-list", requirePermission("po.create", "po.view", "grn.receive"), async (req, res) => res.json(await po.buyList(req.user)));


router.get("/grn/:grnId", sees, async (req, res) => res.json(await grns.getById(req.params.grnId, req.user)));


router.patch("/deliveries/:deliveryId", requirePermission("delivery.record"), async (req, res) =>
  res.json(await deliveries.update(req.params.deliveryId, req.user, {}, req.body)),
);
router.post("/deliveries/:deliveryId/attachments", requirePermission("delivery.record", "grn.receive"), oneDocument("file"), async (req, res) =>
  res.status(201).json(await deliveries.attach(req.params.deliveryId, req.user, req.file, {})),
);
router.delete("/deliveries/:deliveryId/attachments/:fileId", requirePermission("delivery.record"), async (req, res) => {
  await deliveries.detach(req.params.deliveryId, req.params.fileId, req.user, {});
  res.status(204).end();
});


router.get("/", sees, async (req, res) => res.json(await po.list(req.user, { mine: req.query.mine === "true" })));
router.post("/", raises, async (req, res) => res.status(201).json(await po.create(req.user, req.body)));

router.get("/:id", sees, async (req, res) => res.json(await po.getById(req.params.id, req.user)));
router.patch("/:id", raises, async (req, res) => res.json(await po.update(req.params.id, req.user, req.body)));

router.post("/:id/submit", raises, async (req, res) => res.json(await po.submit(req.params.id, req.user)));
router.post("/:id/decide", requirePermission("po.approve"), async (req, res) => res.json(await po.decide(req.params.id, req.user, req.body)));
router.post("/:id/send", raises, async (req, res) => res.json(await po.sendToVendor(req.params.id, req.user)));
router.post("/:id/cancel", raises, async (req, res) => res.json(await po.cancel(req.params.id, req.user, req.body)));
router.post("/:id/short-close", raises, async (req, res) => res.json(await po.shortClose(req.params.id, req.user, req.body)));
router.post("/:id/close", raises, async (req, res) => res.json(await po.close(req.params.id, req.user)));


router.post("/:id/deliveries", requirePermission("delivery.record"), async (req, res) =>
  res.status(201).json(await deliveries.create(req.params.id, req.user, {}, req.body)),
);


router.post("/:id/receive", requirePermission("grn.receive"), async (req, res) => res.status(201).json(await grns.receive(req.params.id, req.user, req.body)));

export default router;
