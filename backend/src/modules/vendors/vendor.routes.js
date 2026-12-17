import { Router } from "express";
import * as vendors from "./vendor.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

const router = Router();

router.use(requireAuth);

const sees = requirePermission("vendors.view", "vendors.manage");
const keeps = requirePermission("vendors.manage");


router.get("/options", sees, async (_req, res) => res.json({ supplies: vendors.SUPPLIES, paymentTerms: vendors.PAYMENT_TERMS }));

router.get("/", sees, async (req, res) => res.json(await vendors.list(req.user, { activeOnly: req.query.active === "true" })));
router.post("/", keeps, async (req, res) => res.status(201).json(await vendors.create(req.user, req.body)));

router.get("/:id", sees, async (req, res) => res.json(await vendors.getById(req.params.id, req.user)));
router.patch("/:id", keeps, async (req, res) => res.json(await vendors.update(req.params.id, req.user, req.body)));


router.post("/:id/portal", keeps, async (req, res) => res.json(await vendors.setPortal(req.params.id, req.user, req.body)));

export default router;
