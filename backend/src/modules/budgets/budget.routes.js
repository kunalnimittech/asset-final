import { Router } from "express";
import * as budgets from "./budget.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

const router = Router();

router.use(requireAuth);

const sees = requirePermission("budget.view", "budget.manage");
const keeps = requirePermission("budget.manage");

router.get("/", sees, async (req, res) => res.json(await budgets.list(req.user, { activeOnly: req.query.active === "true" })));
router.post("/", keeps, async (req, res) => res.status(201).json(await budgets.create(req.user, req.body)));

router.get("/:id", sees, async (req, res) => res.json(await budgets.getById(req.params.id, req.user)));
router.patch("/:id", keeps, async (req, res) => res.json(await budgets.update(req.params.id, req.user, req.body)));

export default router;
