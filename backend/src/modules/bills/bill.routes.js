import { Router } from "express";
import * as bills from "./bill.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";
import { oneDocument } from "../../middleware/upload.js";

const router = Router();

router.use(requireAuth);

const sees = requirePermission("bills.view", "bills.manage", "bills.approve");
const keeps = requirePermission("bills.manage");

// Fixed paths before /:id, or "queue" would be read as a bill id.
router.get("/queue", sees, async (req, res) => res.json(await bills.queue(req.user)));
router.get("/asset/:assetId", sees, async (req, res) => res.json(await bills.forAsset(req.params.assetId, req.user)));

router.get("/", sees, async (req, res) => res.json(await bills.list(req.user)));
router.post("/", keeps, async (req, res) => res.status(201).json(await bills.create(req.user, req.body)));

router.get("/:id", sees, async (req, res) => res.json(await bills.getById(req.params.id, req.user)));
router.patch("/:id", keeps, async (req, res) => res.json(await bills.update(req.params.id, req.user, req.body)));

router.post("/:id/submit", keeps, async (req, res) => res.json(await bills.submit(req.params.id, req.user)));
router.post("/:id/decide", requirePermission("bills.approve"), async (req, res) => res.json(await bills.decide(req.params.id, req.user, req.body)));
router.post("/:id/pay", keeps, async (req, res) => res.json(await bills.pay(req.params.id, req.user, req.body)));
router.post("/:id/cancel", keeps, async (req, res) => res.json(await bills.cancel(req.params.id, req.user, req.body)));

// The invoice copy: their document, filed against the bill and the asset.
router.post("/:id/attachments", keeps, oneDocument("file"), async (req, res) => res.status(201).json(await bills.attach(req.params.id, req.user, req.file)));
router.delete("/:id/attachments/:fileId", keeps, async (req, res) => {
  await bills.detach(req.params.id, req.params.fileId, req.user);
  res.status(204).end();
});

export default router;
