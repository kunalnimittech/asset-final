import { Router } from "express";
import * as pm from "./maintenance.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

const router = Router();

router.use(requireAuth);

const sees = requirePermission("maintenance.view", "maintenance.manage");
const plans = requirePermission("maintenance.manage");



router.get("/calendar", sees, async (req, res) => res.json(await pm.calendar(req.user, { from: req.query.from, to: req.query.to })));


router.get("/overview", sees, async (req, res) => res.json(await pm.overview(req.user)));


router.get("/expiring", sees, async (req, res) => res.json(await pm.expiring(req.user)));


router.get("/asset/:assetId", sees, async (req, res) => res.json(await pm.forAsset(req.params.assetId, req.user)));


router.post("/visits/:visitId/work-order", plans, async (req, res) => res.status(201).json(await pm.raiseWorkOrder(req.params.visitId, req.user, req.body ?? {})));
router.post("/visits/:visitId/done", sees, async (req, res) => res.json(await pm.completeVisit(req.params.visitId, req.user, req.body ?? {})));
router.post("/visits/:visitId/skip", plans, async (req, res) => res.json(await pm.skipVisit(req.params.visitId, req.user, req.body ?? {})));


router.post("/from-work-order/:workOrderId", plans, async (req, res) => res.status(201).json(await pm.fromWorkOrder(req.params.workOrderId, req.user, req.body ?? {})));


router.get("/", sees, async (req, res) => res.json(await pm.list(req.user)));
router.post("/", plans, async (req, res) => res.status(201).json(await pm.create(req.user, req.body ?? {})));

router.get("/:id", sees, async (req, res) => res.json(await pm.getById(req.params.id, req.user)));
router.patch("/:id", plans, async (req, res) => res.json(await pm.update(req.params.id, req.user, req.body ?? {})));
router.post("/:id/cancel", plans, async (req, res) => res.json(await pm.cancel(req.params.id, req.user, req.body ?? {})));
router.post("/:id/visits", plans, async (req, res) => res.status(201).json(await pm.addVisit(req.params.id, req.user, req.body ?? {})));

export default router;
