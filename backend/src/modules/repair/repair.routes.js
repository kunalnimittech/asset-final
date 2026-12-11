import { Router } from "express";
import * as repair from "./repair.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

// /api/repair-contacts — who we call when something breaks.
// Reading it is also what the complaint's "send for repair" picker needs.
const router = Router();

router.use(requireAuth);

router.get("/", requirePermission("repair.view", "repair.manage", "complaints.assign", "workorders.manage"), async (_req, res) => res.json(await repair.list()));
router.post("/", requirePermission("repair.manage"), async (req, res) => res.status(201).json(await repair.create(req.body, req.user)));
router.patch("/:id", requirePermission("repair.manage"), async (req, res) => res.json(await repair.update(req.params.id, req.body, req.user)));
router.delete("/:id", requirePermission("repair.manage"), async (req, res) => {
  await repair.remove(req.params.id);
  res.status(204).end();
});

export default router;
