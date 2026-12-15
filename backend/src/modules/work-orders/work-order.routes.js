import { Router } from "express";
import * as workOrders from "./work-order.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

// /api/work-orders — the jobs: who is fixing what, and how far along.
//
// Reads need no permission beyond being signed in, because the service only
// ever hands back what the viewer is allowed to see: every job for whoever
// sees all of them, their own for whoever was given one, their team's for a
// manager, and nothing at all for everybody else. Writes are checked there
// too, per job, since "may I touch this one" depends on whose it is.
const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => res.json(await workOrders.list(req.user)));
// Raise a job: { complaintId, route, assigneeId | repairContactId, dueOn? } off
// a complaint, or { assetId | licenseSeatId | other, title, kind, ... } on its own.
router.post("/", requirePermission("workorders.manage", "complaints.assign"), async (req, res) =>
  res.status(201).json(await workOrders.create(req.user, req.body)),
);
router.get("/:id", async (req, res) => res.json(await workOrders.getById(req.params.id, req.user)));
// Move it along: { status, workNote?, cost?, priority?, dueOn?, details? }.
router.patch("/:id", async (req, res) => res.json(await workOrders.update(req.params.id, req.user, req.body)));
// Hand it to somebody else: { route, assigneeId | repairContactId }.
router.post("/:id/reassign", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.reassign(req.params.id, req.user, req.body)),
);
// Give up on it: { reason? }. The complaint goes back to the admin.
router.post("/:id/cancel", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.cancel(req.params.id, req.user, req.body)),
);
router.post("/:id/send-to-accounts", requirePermission("workorders.manage"), async (req, res) =>
  res.json(await workOrders.sendToAccounts(req.params.id, req.user, req.body)),
);

export default router;
